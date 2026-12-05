package com.automation.core.utils;

import com.automation.core.config.ConfigReader;
import com.automation.core.selfhealing.SelfHealingEngine;
import io.qameta.allure.Param;
import io.qameta.allure.Step;
import io.qameta.allure.model.Parameter;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebDriverException;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Centralised "human pause" engine.
 * Previously, human-like delay was only applied AFTER a whole test
 * finished (in TestListener), and individual test/page classes used
 * hardcoded pause(1)/Thread.sleep(1500) calls scattered everywhere.
 * That meant the delay was not actually human-like between individual
 * actions (click, type, navigate) - the exact steps a human eye/bot
 * detector would look at.
 * This class fixes that by giving Page Objects a single, config-driven
 * way to click/type with a randomized pause BEFORE each interaction,
 * and (for typing) randomized inter-keystroke delay. All timings come
 * from config (human.pause.*) so they can be tuned per site or turned
 * off entirely for fast CI smoke runs via human.pause.enabled=false.
 */
public final class HumanActions {

    private HumanActions() {
    }

    // ---------------------------------------------------------------
    // Core pause primitives
    // ---------------------------------------------------------------

    /** Sleeps a random duration between human.pause.min and human.pause.max (ms). */
    public static void pause() {
        pauseBetween(
            ConfigReader.getInt("human.pause.min", 400),
            ConfigReader.getInt("human.pause.max", 1200)
        );
    }

    /** Sleeps a random duration between human.pause.postTest.min/max (ms). Used after a test finishes. */
    public static void postTestPause() {
        pauseBetween(
            ConfigReader.getInt("human.pause.postTest.min", 500),
            ConfigReader.getInt("human.pause.postTest.max", 1500)
        );
    }

    /**
     * Small, UNCONDITIONAL sleep (ignores human.pause.enabled) for the
     * handful of low-level interactions — currently just the step-by-step
     * mouse drag in DraggablePage.smoothDrag() — where the delay isn't
     * about looking "human", it's a real prerequisite for the browser/page
     * JS to register the interaction at all. jQuery UI's draggable() binds
     * its drag-start on mousedown and only begins tracking once it sees a
     * mousemove some (small) distance/time after that — firing clickAndHold
     * immediately followed by a burst of zero-delay moveByOffset calls (as
     * happened with human.pause.enabled=false, the flag every Jenkins/CI
     * regression run passes for speed) can race past that threshold check
     * and silently produce a no-op drag. Regular pause() is deliberately a
     * no-op under that flag; this one stays on so drag mechanics remain
     * reliable in CI regardless of the human-pause setting.
     */
    public static void microPause() {
        sleep(60);
    }

    private static void pauseBetween(int min, int max) {
        if (!ConfigReader.getBoolean("human.pause.enabled", true)) {
            return;
        }
        if (max < min) {
            max = min;
        }
        int delay = (max == min) ? min : ThreadLocalRandom.current().nextInt(min, max + 1);
        sleep(delay);
    }

    private static void sleep(int millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    // ---------------------------------------------------------------
    // Wrapped interactions - use these from Page Objects instead of
    // calling driver.findElement(...).click() / sendKeys(...) directly
    // ---------------------------------------------------------------

    @Step("Click element: {locator}")
    public static void click(WebDriver driver, By locator) {
        WebElement element = waitFor(driver, locator);
        pause();
        element.click();
    }

    @Step("Click element")
    public static void click(WebDriver driver, WebElement element) {
        pause();
        element.click();
    }

    /**
     * Types {@code text} into the element with human-like pacing.
     *
     * <p>If the locator names a secret-bearing field (password, token, ...
     * see {@link SensitiveData#isSensitiveName}) the call is routed through
     * {@link #typeSecret}, so the typed value never reaches the Allure step
     * name/parameters. BUG FIX: this method's step name used to interpolate
     * {@code {text}} unconditionally, which wrote every password typed via
     * a page object (e.g. saucedemo's LoginPage) into the Allure report.
     */
    public static void type(WebDriver driver, By locator, String text) {
        if (SensitiveData.isSensitiveName(String.valueOf(locator))) {
            typeSecret(driver, locator, text);
        } else {
            typeVisible(driver, locator, text);
        }
    }

    /**
     * Like {@link #type}, but empties the field first so the result is exactly {@code text}, never
     * "whatever was already there + text". Use it for form entry where the field must hold only the
     * given value (login forms): a browser can hand a field back with a previous value in it (form
     * restoration / autofill - seen on Safari, which reuses one session for the whole run), and
     * plain {@code sendKeys} then appends and the credentials come out wrong.
     */
    public static void replaceText(WebDriver driver, By locator, String text) {
        clearIfPossible(driver, locator);
        type(driver, locator, text);
    }

    /** Same as {@link #replaceText} but the value is always masked in the report. */
    public static void replaceTextSecret(WebDriver driver, By locator, String text) {
        clearIfPossible(driver, locator);
        typeSecret(driver, locator, text);
    }

    /** Clears a text field; a field that cannot be cleared (file input, read-only) is left alone. */
    private static void clearIfPossible(WebDriver driver, By locator) {
        try {
            waitFor(driver, locator).clear();
        } catch (WebDriverException ignored) {
            // e.g. InvalidElementStateException on <input type=file>: nothing to clear, type as usual
        }
    }

    /** Same as {@link #type} but the value is always masked in the report, whatever the locator looks like. */
    @Step("Type [masked] into element: {locator}")
    public static void typeSecret(WebDriver driver, By locator,
                                  @Param(mode = Parameter.Mode.MASKED) String text) {
        WebElement element = waitFor(driver, locator);
        pause();
        typeHumanLike(element, text);
    }

    @Step("Type \"{text}\" into element: {locator}")
    private static void typeVisible(WebDriver driver, By locator, String text) {
        WebElement element = waitFor(driver, locator);
        pause();
        typeHumanLike(element, text);
    }

    /** Types text one chunk at a time with a small randomized delay, mimicking human typing speed. */
    public static void typeHumanLike(WebElement element, String text) {
        boolean enabled = ConfigReader.getBoolean("human.pause.enabled", true);
        if (text == null) {
            return; // nothing to type — WebElement.sendKeys(null) would throw IllegalArgumentException
        }
        if (!enabled || text.isEmpty()) {
            element.sendKeys(text);
            return;
        }

        int min = ConfigReader.getInt("human.pause.typing.min", 40);
        int max = ConfigReader.getInt("human.pause.typing.max", 120);

        for (char c : text.toCharArray()) {
            element.sendKeys(String.valueOf(c));
            int delay = (max <= min) ? min : ThreadLocalRandom.current().nextInt(min, max + 1);
            sleep(delay);
        }
    }

    /**
     * Reliable hover: a real Selenium {@link Actions} mouse move PLUS a
     * JS-dispatched mouseover/mouseenter/mousemove fallback on the same
     * element.
     * <p>
     * BUG FIX (confirmed against a live Jenkins run — MenuTest#verifySubItemOnHover
     * and #verifySubSubItemOnHover both failed/timed-out, and
     * ToolTipsTest#verifyButtonTooltip / #verifyTextFieldTooltip both timed out
     * waiting for .tooltip-inner): every one of these widgets reveals its
     * content via a real "mouseenter"/"mouseover" JS listener (Bootstrap's
     * tooltip plugin, and demoqa's menu component), not a pure CSS
     * {@code :hover} rule that any pointer-position change would satisfy.
     * Headless Chrome (this whole suite runs with {@code -Dheadless=true} in
     * Jenkins, see the Jenkinsfile) has a long-standing, well-documented
     * inconsistency where a single {@code Actions.moveToElement(...).perform()}
     * synthesizes the pointer's final position correctly but does not always
     * dispatch the intermediate mouseover/mouseenter events those JS listeners
     * are waiting for — so the element LOOKS hovered (and a human eyeballing a
     * non-headless run would never see the bug) while the app's own JS never
     * actually reacted. That's exactly why this passed locally/non-headless
     * but flaked specifically in CI. Dispatching the events directly via JS as
     * a belt-and-braces fallback alongside the real Actions move means the
     * listener fires regardless of whether the native synthetic event made it
     * through.
     */
    public static void hover(WebDriver driver, WebElement element) {
        new Actions(driver).moveToElement(element).perform();
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            js.executeScript(
                "var el = arguments[0];"
                    + "var r = el.getBoundingClientRect();"
                    + "var cx = r.left + r.width / 2, cy = r.top + r.height / 2;"
                    + "['mouseover', 'mouseenter', 'mousemove'].forEach(function(type) {"
                    + "  el.dispatchEvent(new MouseEvent(type, {"
                    + "    bubbles: true, cancelable: true, view: window,"
                    + "    clientX: cx, clientY: cy"
                    + "  }));"
                    + "});",
                element);
        } catch (Exception ignored) {
            // Best-effort fallback only — the real Actions move above is the
            // primary mechanism; a JS dispatch failure (e.g. a detached
            // element) shouldn't fail the hover outright.
        }
    }

    /**
     * Routed through SelfHealingEngine (instead of a bare
     * wait.until(ExpectedConditions.elementToBeClickable(...))) so that the
     * two most-used interaction methods in the whole framework — click()
     * and type() — automatically recover when a page's markup drifts,
     * rather than failing every test that touches the moved element.
     */
    private static WebElement waitFor(WebDriver driver, By locator) {
        WebDriverWait wait = new WebDriverWait(driver,
            Duration.ofSeconds(ConfigReader.getInt("timeout", 10)));
        return SelfHealingEngine.findClickable(driver, wait, locator);
    }
}
