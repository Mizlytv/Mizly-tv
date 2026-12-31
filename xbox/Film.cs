using System;
using System.Linq;
using System.Threading.Tasks;
using Windows.Data.Json;
using Windows.Graphics.Display.Core;
using Windows.Media.Core;
using Windows.Media.Playback;
using Windows.System.Display;
using Windows.UI.Core;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;
using Windows.UI.Xaml.Media;

namespace Mizly {
  /// <summary>The Xbox's own player: the untouched file, in 4K and HDR. What it can't show it says, and then the page plays it, with the media server converting if needed. The names it tells are mpv's, as on every device.</summary>
  class Film {
    static readonly Guid Transfer = new Guid("5fb0fce9-be5c-4935-a811-ec838f8eed93");   // MF_MT_TRANSFER_FUNCTION
    readonly MediaPlayerElement screen; readonly Action<string, IJsonValue> tell; readonly CoreDispatcher here;
    readonly MediaPlayer player = new MediaPlayer { AutoPlay = false };
    readonly DisplayRequest awake = new DisplayRequest();
    readonly DispatcherTimer clock = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
    MediaPlaybackItem item; int audio, sub; bool opened, skipping, paused = true, lit, switched; double rate = 1, zoom = 1;

    public Film(MediaPlayerElement on, Action<string, IJsonValue> say) {
      screen = on; tell = say; here = on.Dispatcher;
      player.CommandManager.IsEnabled = false;
      screen.SetMediaPlayer(player);
      player.MediaOpened += (_, e) => Do(async () => await Opened());
      player.MediaFailed += (_, e) => Do(() => Fail((e.Error == MediaPlayerError.NetworkError ? "network " : "") + e.Error + " " + e.ErrorMessage));
      player.MediaEnded += (_, e) => Do(() => { if (opened) Tell("eof-reached", true); });
      player.PlaybackSession.SeekCompleted += (_, e) => Do(() => { if (opened && skipping) { skipping = false; tell("ready", null); } });
      player.PlaybackSession.PlaybackStateChanged += (session, e) => Do(() => {
        if (opened && !skipping) Tell("paused-for-cache", session.PlaybackState == MediaPlaybackState.Buffering);
        Light(session.PlaybackState == MediaPlaybackState.Playing);
      });
      clock.Tick += (_, e) => {
        if (!opened) return;
        if (!skipping) Tell("time-pos", player.PlaybackSession.Position.TotalSeconds);
        var ahead = player.PlaybackSession.GetBufferedRanges().LastOrDefault(r => r.Start <= player.PlaybackSession.Position);
        Tell("demuxer-cache-time", Math.Max(ahead.End.TotalSeconds, player.PlaybackSession.Position.TotalSeconds));
      };
    }
    void Do(Action what) => _ = here.RunAsync(CoreDispatcherPriority.Normal, () => what());
    void Tell(string name, bool value) => tell(name, JsonValue.CreateBooleanValue(value));
    void Tell(string name, double value) => tell(name, JsonValue.CreateNumberValue(value));
    void Tell(string name, string value) => tell(name, JsonValue.CreateStringValue(value));
    void Light(bool on) { if (on == lit) return; lit = on; if (on) awake.RequestActive(); else awake.RequestRelease(); }   // no screen saver during a film

    public void Load(string url, double start, int audio, int sub) {
      Clear();
      this.audio = audio; this.sub = sub;
      if (!Uri.TryCreate(url, UriKind.Absolute, out var address)) { Fail("no address"); return; }
      item = new MediaPlaybackItem(MediaSource.CreateFromUri(address), TimeSpan.FromSeconds(start));
      player.Source = item;
    }

    async Task Opened() {
      var one = item;
      if (one == null || opened) return;
      var picture = one.VideoTracks.FirstOrDefault();
      if (picture == null) { Fail("no picture"); return; }
      if (!Can(picture.SupportInfo.DecoderStatus)) { Fail("picture " + picture.GetEncodingProperties().Subtype); return; }
      if (audio > 0) {
        if (audio > one.AudioTracks.Count) { Fail("no such sound"); return; }
        var sound = one.AudioTracks[audio - 1];
        if (!Can(sound.SupportInfo.DecoderStatus)) { Fail("sound " + sound.GetEncodingProperties().Subtype); return; }   // it would play without sound otherwise
        one.AudioTracks.SelectedIndex = audio - 1;
      }
      for (var n = 0; n < one.TimedMetadataTracks.Count; n++) one.TimedMetadataTracks.SetPresentationMode((uint)n, n == sub - 1 ? TimedMetadataTrackPresentationMode.PlatformPresented : TimedMetadataTrackPresentationMode.Disabled);
      if (sub > one.TimedMetadataTracks.Count) { Fail("no such subtitles"); return; }

      var about = picture.GetEncodingProperties(); var fps = about.FrameRate.Denominator > 0 ? (double)about.FrameRate.Numerator / about.FrameRate.Denominator : 0;
      var gamma = about.Properties.TryGetValue(Transfer, out var how) ? Convert.ToUInt32(how) : 0;   // MFVideoTransFunc_2084 and _HLG
      await Fit(about.Width, fps, gamma == 15 || gamma == 16);
      if (one != item) return;
      opened = true; Closer();
      Tell("duration", player.PlaybackSession.NaturalDuration.TotalSeconds);
      tell("video-params", new JsonObject { ["w"] = JsonValue.CreateNumberValue(about.Width), ["h"] = JsonValue.CreateNumberValue(about.Height), ["gamma"] = JsonValue.CreateStringValue(gamma == 15 ? "pq" : gamma == 16 ? "hlg" : "") });
      Tell("video-codec", about.Subtype.ToLowerInvariant());
      if (fps > 0) Tell("container-fps", fps);
      if (one.AudioTracks.Count > 0 && one.AudioTracks.SelectedIndex >= 0) {
        var sound = one.AudioTracks[one.AudioTracks.SelectedIndex].GetEncodingProperties();
        Tell("audio-codec-name", sound.Subtype.ToLowerInvariant());
        tell("audio-params", new JsonObject { ["samplerate"] = JsonValue.CreateNumberValue(sound.SampleRate), ["channel-count"] = JsonValue.CreateNumberValue(sound.ChannelCount) });
      }
      tell("loaded", null); tell("ready", null);
      player.PlaybackSession.PlaybackRate = rate;
      if (!paused) player.Play();
      clock.Start();
    }
    static bool Can(MediaDecoderStatus status) => status == MediaDecoderStatus.FullySupported || status == MediaDecoderStatus.Degraded;

    /// <summary>Puts the TV in the film's own size, speed and colors. Only a Xbox can; elsewhere there is nothing to set.</summary>
    async Task Fit(uint width, double fps, bool hdr) {
      var tv = HdmiDisplayInformation.GetForCurrentView();
      if (tv == null) return;
      try {
        var rate = tv.GetSupportedDisplayModes().Where(m => m.ResolutionWidthInRawPixels == (width > 1920 ? 3840u : 1920u) && (!hdr || m.IsSmpte2084Supported))
          .OrderBy(m => fps > 0 ? Off(m.RefreshRate, fps) : Math.Abs(m.RefreshRate - 60)).ThenByDescending(m => m.RefreshRate).ThenByDescending(m => m.BitsPerPixel).FirstOrDefault();
        if (rate == null) return;
        switched = true;
        await tv.RequestSetCurrentDisplayModeAsync(rate, hdr ? HdmiDisplayHdrOption.Eotf2084 : HdmiDisplayHdrOption.EotfSdr);
      } catch (Exception) { }   // the film plays in the mode the TV was in
    }
    /// <summary>How far a screen's speed is from showing every picture equally long.</summary>
    static double Off(double hertz, double fps) { var times = Math.Max(1, Math.Round(hertz / fps)); return Math.Round(Math.Abs(hertz - fps * times), 2); }

    public void Set(string name, double value) {
      switch (name) {
        case "pause": paused = value != 0; if (opened) { if (paused) player.Pause(); else player.Play(); } break;
        case "speed": rate = value; if (opened) player.PlaybackSession.PlaybackRate = value; break;
        case "volume": player.Volume = Math.Max(0, Math.Min(1, value)); break;
        case "zoom": zoom = Math.Max(1, Math.Min(4, value)); Closer(); break;
        case "mute": player.IsMuted = value != 0; break;
        case "time": if (opened) { skipping = true; player.PlaybackSession.Position = TimeSpan.FromSeconds(value); } break;
      }
    }
    /// <summary>The picture gets bigger than the screen, so no black border is left. The page knows how much. With subtitles it never gets taller than the screen, because the Xbox draws them on the picture.</summary>
    void Closer() {
      double w = player.PlaybackSession.NaturalVideoWidth, h = player.PlaybackSession.NaturalVideoHeight, across = screen.ActualWidth, down = screen.ActualHeight, by = zoom;
      if (sub > 0 && w > 0 && h > 0 && across > 0) by = Math.Min(by, down / (h * Math.Min(across / w, down / h)));
      screen.RenderTransformOrigin = new Windows.Foundation.Point(.5, .5);
      screen.RenderTransform = new ScaleTransform { ScaleX = by, ScaleY = by };
    }
    /// <summary>Someone left for the Xbox's home screen.</summary>
    public void Pause() { if (opened && !paused) { paused = true; player.Pause(); Tell("pause", true); } }

    void Fail(string why) { if (item == null) return; Stop(); Tell("failed", why); }
    void Clear() { clock.Stop(); opened = skipping = false; item?.Source.Dispose(); item = null; player.Source = null; Light(false); }
    public void Stop() {
      Clear();
      if (switched) { switched = false; _ = HdmiDisplayInformation.GetForCurrentView()?.SetDefaultDisplayModeAsync(); }
    }
  }
}
