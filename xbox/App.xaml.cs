using System;
using Windows.ApplicationModel.Activation;
using Windows.Foundation;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;

namespace Mizly {
  sealed partial class App : Application {
    public App() {
      // The page is see-through while a film plays, because the film is behind it. This has to be said before the web view exists.
      Environment.SetEnvironmentVariable("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "00FFFFFF");
#if DEBUG
      Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--remote-debugging-port=9222 --remote-allow-origins=*");   // so the test can look inside
#endif
      InitializeComponent();
      RequiresPointerMode = ApplicationRequiresPointerMode.WhenRequested;   // no mouse pointer moved by the stick
    }

    protected override void OnLaunched(LaunchActivatedEventArgs e) {
      var view = ApplicationView.GetForCurrentView();
      view.SetDesiredBoundsMode(ApplicationViewBoundsMode.UseCoreWindow);   // up to the edges: Mizly's pages keep their own distance
      ApplicationView.PreferredLaunchViewSize = new Size(960, 540);         // only matters on a computer, for testing
      ApplicationView.PreferredLaunchWindowingMode = ApplicationViewWindowingMode.PreferredLaunchViewSize;
      if (Window.Current.Content == null) Window.Current.Content = new MainPage();
      Window.Current.Activate();
    }
  }
}
