package com.automation.mobile.core;

import java.util.Locale;
import com.automation.core.config.ConfigReader;
import com.automation.core.exceptions.DriverInitializationException;
import io.appium.java_client.android.AndroidDriver;
import io.appium.java_client.android.options.UiAutomator2Options;
import io.appium.java_client.ios.IOSDriver;
import io.appium.java_client.ios.options.XCUITestOptions;
import org.openqa.selenium.WebDriverException;
import org.openqa.selenium.remote.RemoteWebDriver;

import java.io.File;
import java.net.URI;
import java.net.URL;
import java.time.Duration;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Mobile counterpart to core.driver.DriverFactory — same "one place creates
 * the driver" pattern, retargeted at Appium instead of a local/grid browser.
 *
 * Verified end-to-end against a real Genymotion emulator (Android 15/API 35)
 * and a real Samsung Galaxy S24 device — see the "Verified" section and the
 * "Real Device Walkthrough" in mobile/README.md for the exact steps. Before
 * pointing this at a different app:
 *
 *   1. Start an Appium server ({@code npm install -g appium && appium}), or point
 *      appium.server.url at a remote/cloud grid (BrowserStack, Sauce Labs,
 *      a self-hosted Appium grid, etc.)
 *   2. Set mobile.app.path to a real .apk (Android) or .ipa/.app (iOS) —
 *      see src/test/resources/config/mobile.properties.example
 *   3. For a real device (as opposed to an emulator/simulator), set
 *      mobile.device.name / mobile.platform.version to match it.
 *
 * Natural fit for the government Android apps already covered by manual
 * testing (PM Gati Shakti, ministry portals, etc.) — wrap each app's screens
 * as Page Objects under com.automation.mobile.sites.<app>.pages the same
 * way com.automation.sites.demoqa.pages does for web.
 */
public final class AppiumDriverFactory {

    private static final Logger logger = LoggerFactory.getLogger(AppiumDriverFactory.class);

    private AppiumDriverFactory() {
    }

    public static RemoteWebDriver createDriver() {
        String platform = ConfigReader.get("mobile.platform", "android").toLowerCase(Locale.ROOT);
        String serverUrl = ConfigReader.get("appium.server.url", "http://127.0.0.1:4723");

        return switch (platform) {
            case "android" -> createAndroidDriver(serverUrl);
            case "ios" -> createIosDriver(serverUrl);
            default -> throw new DriverInitializationException("[AppiumDriverFactory] mobile.platform not supported: "
                + platform + ". Supported: android, ios");
        };
    }

    /**
     * Like {@link ConfigReader#get(String, String)}, except that a -D system property that is set to an
     * EMPTY value still wins over config/mobile.properties. ConfigReader treats an empty -D value as
     * "not set", which is right for most keys, but here an empty value is the only way for the dashboard
     * to say "no activity / no app file for this run" instead of inheriting the demo values shipped in
     * mobile.properties (package com.android.settings, activity .Settings) — which would otherwise be
     * applied to the user's own app and fail or open the wrong screen.
     */
    private static String target(String key) {
        String sys = System.getProperty(key);
        return sys != null ? sys.trim() : ConfigReader.get(key, "").trim();
    }

    private static RemoteWebDriver createAndroidDriver(String serverUrl) {
        UiAutomator2Options options = new UiAutomator2Options();
        options.setDeviceName(ConfigReader.get("mobile.device.name", "emulator-5554"));
        options.setAutomationName("UiAutomator2");

        String udid = ConfigReader.get("mobile.device.udid", "").trim();
        if (!udid.isEmpty()) {
            options.setUdid(udid);
        }

        String appPath = target("mobile.app.path");
        if (!appPath.isEmpty()) {
            File appFile = new File(appPath).getAbsoluteFile();
            if (!appFile.isFile()) {
                // Appium would fail much later with a vague "Cannot find app" session error.
                throw new DriverInitializationException("[AppiumDriverFactory] mobile.app.path does not point "
                    + "to a file on this computer: " + appFile);
            }
            options.setApp(appFile.getPath());
        } else {
            // Testing an already-installed app by package/activity instead of
            // installing a fresh .apk — set these instead of mobile.app.path.
            String appPackage = target("mobile.app.package");
            String appActivity = target("mobile.app.activity");
            if (!appPackage.isEmpty()) {
                options.setAppPackage(appPackage);
            }
            if (!appActivity.isEmpty()) {
                options.setAppActivity(appActivity);
            }
            if (appPackage.isEmpty() && appActivity.isEmpty()) {
                // Appium itself only logs this fact deep in its own server
                // log ("Neither 'app' nor 'appPackage' was set..."), which is
                // easy to miss — the session still starts "successfully",
                // just sitting on whatever screen the device happened to be
                // on (usually the home launcher), so every element lookup in
                // the test then fails with a confusing NoSuchElementError
                // that looks unrelated to configuration. Surface it here,
                // in our own log, right where the driver is being built.
                logger.warn("[AppiumDriverFactory] No mobile.app.path, mobile.app.package, or "
                    + "mobile.app.activity set — the session will start with NO target app "
                    + "(landing on whatever screen the device is already on, typically the home "
                    + "launcher). If your test expects a specific app/screen, set "
                    + "mobile.app.path (fresh install) or mobile.app.package + mobile.app.activity "
                    + "(already-installed app) in mobile.properties or via -D overrides.");
            }
        }

        String platformVersion = ConfigReader.get("mobile.platform.version", "");
        if (!platformVersion.isEmpty()) {
            options.setPlatformVersion(platformVersion);
        }

        options.setNewCommandTimeout(Duration.ofSeconds(ConfigReader.getInt("mobile.newCommandTimeout", 120)));
        options.setNoReset(ConfigReader.getBoolean("mobile.noReset", false));

        return createWithSessionRetry("android", () -> new AndroidDriver(toUrl(serverUrl), options));
    }

    private static RemoteWebDriver createIosDriver(String serverUrl) {
        XCUITestOptions options = new XCUITestOptions();
        options.setDeviceName(ConfigReader.get("mobile.device.name", "iPhone Simulator"));

        String iosUdid = ConfigReader.get("mobile.device.udid", "").trim();
        if (!iosUdid.isEmpty()) {
            options.setUdid(iosUdid);
        }

        String appPath = target("mobile.app.path");
        if (!appPath.isEmpty()) {
            File appFile = new File(appPath).getAbsoluteFile();
            if (!appFile.exists()) {
                throw new DriverInitializationException("[AppiumDriverFactory] mobile.app.path does not exist "
                    + "on this computer: " + appFile);
            }
            options.setApp(appFile.getPath());
        } else {
            // iOS/XCUITest has no package+activity equivalent to Android's
            // already-installed-app targeting — mobile.app.path is the only
            // way to point at an app here. Same reasoning as the Android
            // branch above: warn plainly in our own log rather than letting
            // this surface only as a confusing NoSuchElementError later.
            logger.warn("[AppiumDriverFactory] No mobile.app.path set for iOS — the session "
                + "will start with NO target app (landing on whatever screen the simulator/device "
                + "is already on). Set mobile.app.path to a .ipa/.app in mobile.properties or via "
                + "-D overrides if your test expects a specific app/screen.");
        }

        String platformVersion = ConfigReader.get("mobile.platform.version", "");
        if (!platformVersion.isEmpty()) {
            options.setPlatformVersion(platformVersion);
        }

        options.setNewCommandTimeout(Duration.ofSeconds(ConfigReader.getInt("mobile.newCommandTimeout", 120)));
        options.setNoReset(ConfigReader.getBoolean("mobile.noReset", false));

        return createWithSessionRetry("ios", () -> new IOSDriver(toUrl(serverUrl), options));
    }

    // A freshly-booted emulator/simulator commonly answers Appium's own
    // health check (used by the CI "Start Appium Server" step) before the
    // device is actually settled enough for UiAutomator2/XCUITest to attach
    // — the instrumentation process, package manager, or home launcher can
    // still be finishing init for several seconds after `sys.boot_completed`
    // flips. That produces a transient SessionNotCreatedException /
    // WebDriverException ("Instrumentation process cannot be initialized",
    // "Failed to start UiAutomator2 server", connection-refused to the
    // just-started Appium server, etc.) on the very first session of a run
    // — exactly the class of infra-timing race DriverFactory already
    // retries for ChromeDriver's ephemeral-port allocation (see
    // createWithPortConflictRetry() there). Unlike that Chrome case, a
    // failed Appium session creation never leaves a half-launched browser
    // process or a claimed port behind, so retrying here is unconditionally
    // safe — no need to narrow this to a specific error-message match.
    // Backoff is longer (1.5-3.5s vs Chrome's 200-600ms jitter) because
    // device/emulator settling is measured in seconds, not a microseconds-
    // scale OS port race.
    private static final int SESSION_CREATION_MAX_ATTEMPTS = 3;

    private static RemoteWebDriver createWithSessionRetry(String platformLabel, Supplier<RemoteWebDriver> creator) {
        WebDriverException lastFailure = null;
        for (int attempt = 1; attempt <= SESSION_CREATION_MAX_ATTEMPTS; attempt++) {
            try {
                if (attempt > 1) {
                    try {
                        Thread.sleep(1500L + (long) (Math.random() * 2000));
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                    }
                    logger.warn("[AppiumDriverFactory] " + platformLabel + " session creation: retrying"
                        + " after a likely device/emulator settling race (attempt " + attempt + "/"
                        + SESSION_CREATION_MAX_ATTEMPTS + "). Previous failure: " + lastFailure.getMessage());
                }
                return creator.get();
            } catch (WebDriverException e) {
                lastFailure = e;
            }
        }
        throw new DriverInitializationException(
            "[AppiumDriverFactory] " + platformLabel + " session failed to start after "
                + SESSION_CREATION_MAX_ATTEMPTS + " attempts. Last error: " + firstLine(lastFailure.getMessage())
                + ". If this happens consistently (not just"
                + " occasionally right after emulator/simulator boot), the underlying cause is a real"
                + " Appium/device problem, not a settling race — check appium.log.",
            lastFailure);
    }

    /** First non-empty line of an Appium error (the rest is Selenium build/driver info). */
    private static String firstLine(String message) {
        if (message == null) {
            return "(no message)";
        }
        for (String line : message.split("\\R")) {
            if (!line.isBlank()) {
                return line.trim();
            }
        }
        return "(no message)";
    }

    private static URL toUrl(String serverUrl) {
        try {
            return URI.create(serverUrl).toURL();
        } catch (Exception e) {
            throw new DriverInitializationException("[AppiumDriverFactory] Invalid appium.server.url: " + serverUrl, e);
        }
    }
}
