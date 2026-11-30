<div align="center">

# 🤖 Selenium Automation Framework
### Advanced Edition

**A production-grade, multi-site Java test automation framework** built on Selenium 4 + TestNG + Maven — with dual reporting, data-driven testing across 5 file formats, keyword-driven scripting, BDD (Cucumber/Gherkin) feature files, accessibility & visual-regression checks, an opt-in performance smoke test, a mobile/Appium module, human-like interaction simulation, a Dockerized Selenium Grid, and a triple CI/CD pipeline.

<p>
  <a href="https://github.com/amitthakor2510-wq/selenium-automation-framework-Advanced/actions/workflows/github-ci.yml"><img alt="CI Status" src="https://github.com/amitthakor2510-wq/selenium-automation-framework-Advanced/actions/workflows/github-ci.yml/badge.svg?branch=main"></a>
  <img alt="Java" src="https://img.shields.io/badge/Java-17-orange?style=flat-square&logo=openjdk&logoColor=white">
  <img alt="Selenium" src="https://img.shields.io/badge/Selenium-4.50.0-43B02A?style=flat-square&logo=selenium&logoColor=white">
  <img alt="TestNG" src="https://img.shields.io/badge/TestNG-7.12.0-orange?style=flat-square">
  <img alt="Maven" src="https://img.shields.io/badge/Maven-Build-C71A36?style=flat-square&logo=apachemaven&logoColor=white">
  <br/>
  <img alt="Allure" src="https://img.shields.io/badge/Allure-2.39.0-FF5252?style=flat-square">
  <img alt="Extent Reports" src="https://img.shields.io/badge/Extent%20Reports-5.1.2-blue?style=flat-square">
  <img alt="Rest Assured" src="https://img.shields.io/badge/Rest%20Assured-5.4.0-25A162?style=flat-square">
  <img alt="JaCoCo" src="https://img.shields.io/badge/Coverage-JaCoCo%200.8.15-C4A000?style=flat-square">
  <img alt="Checkstyle" src="https://img.shields.io/badge/Code%20Style-Checkstyle-6DB33F?style=flat-square">
  <br/>
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Selenium%20Grid-2496ED?style=flat-square&logo=docker&logoColor=white">
  <img alt="CI" src="https://img.shields.io/badge/CI-Jenkins%20%7C%20GitHub%20Actions%20%7C%20GitLab-2088FF?style=flat-square&logo=githubactions&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-lightgrey?style=flat-square">
</p>

</div>

<br/>

## ⚡ At a Glance

| | |
|---|---|
| 🧱 **Language / Build** | Java 17 · Maven |
| 🧪 **Test Runner** | TestNG 7.12.0 (parallel-ready, retry-aware) |
| 🌐 **Browser Engine** | Selenium 4.50.0 (Chrome, Firefox, Edge, Brave, Safari — Safari is macOS-only, no headless mode, one session per machine; see [Safari](docs/configuration.md#-safari)) |
| 📄 **Design Pattern** | Page Object Model |
| 🧩 **Sites Covered** | demoqa.com (Elements, Forms, Widgets, Interactions, Book Store — UI + REST) · saucedemo.com (data-driven + keyword-driven reference site) · SAHMAT (keyword-driven login / forgot-password flows with CAPTCHA solving, staging portal) — demoqa and saucedemo also show the keyword-driven style (`KeywordDrivenTextBoxTest`, `KeywordDrivenLoginTest`) |
| 📊 **Data-Driven Formats** | Excel · CSV · JSON · YAML · ZIP — same `DataRow` shape from every format |
| 🧵 **Keyword-Driven Testing** | CSV-scripted test cases (`NAVIGATE`, `TYPE`, `CLICK`, `VERIFY_*`, ...) resolved against a locator `ObjectRepository` — new scenarios need no Java. See [`KEYWORD_DRIVEN_TESTING.md`](KEYWORD_DRIVEN_TESTING.md) |
| 🎬 **Record & Playback** | Record a browser session into a keyword-driven test (script rows + object-repository locators with fallbacks, secrets kept out, self-healing baselines seeded) and replay it to prove it works — `Scripts/record.sh <site> <TestCase>`. See [`RECORD_AND_PLAYBACK.md`](RECORD_AND_PLAYBACK.md) |
| 🌐 **API Testing** | Rest-Assured — pure-HTTP Book Store flow (`BookStoreApiTest`), independent of the browser tests. **No-code runner:** `./Scripts/api-test.sh --openapi <url>` or YAML/JSON/CSV specs → one HTML report ([guide](docs/API_NO_CODE_GUIDE.md)) |
| ♿ **Accessibility** | axe-core (WCAG/GIGW-adjacent) scanning — opt-in `accessibility` group, `testng-suites/demoqa-accessibility.xml` |
| 🖼️ **Visual Regression** | AShot pixel-diff screenshots — opt-in `visual` group, `testng-suites/demoqa-visual.xml` |
| 🗄️ **Database Assertions** | Check what the app actually stored: read-only-by-default JDBC client with bound parameters and polling assertions (`core/db`) — see [testing guide](docs/testing-guide.md) |
| 🤝 **Consumer Contracts** | Pact-compatible contract verification against the real API plus a stub server for the consumer's own tests (`core/contract`, `testng-suites/api-contracts.xml`) — see [testing guide](docs/testing-guide.md) |
| 🧪 **Flaky Quarantine** | Known-flaky tests (`quarantine.properties` / `@Quarantine`, mandatory expiry date) still run but a failure is reported as skipped, not failed — see [testing guide](docs/testing-guide.md) |
| ⏱️ **Performance Budgets** | Every page load and API call is timed automatically; one over its limit fails the test (`perf.budget.*`, per-endpoint overrides) — see [testing guide](docs/testing-guide.md) |
| ⏱️ **Performance Smoke** | JMeter response-time/response-code check — opt-in `mvn verify -Pperf` |
| 📱 **Mobile (Appium)** | `AndroidDriver`/`IOSDriver` via `com.automation.mobile` — working example against Android's built-in Settings app, `-Dsite=mobile`. See [`mobile/README.md`](src/main/java/com/automation/mobile/README.md) |
| 📈 **Reporting** | Allure (interactive) + Extent (self-contained HTML) + optional PDF summary ([PDF_REPORT.md](PDF_REPORT.md)) |
| 📊 **Code Coverage** | JaCoCo — HTML report at `target/site/jacoco/index.html` on every `mvn test` |
| 🧹 **Code Quality Gate** | Checkstyle (`checkstyle.xml`) — opt-in via `mvn verify` |
| 🔒 **SAST** | SpotBugs + FindSecBugs (`spotbugs-exclude.xml`) — `mvn compile spotbugs:check@spotbugs-check`, `sast` CI job |
| 🧙 **Test Wizard** | No-code UI/API/perf/crawler/accessibility test builder, templates, optional run-from-dashboard — `/wizard` in the dashboard, see [docs/dashboard.md](docs/dashboard.md#-test-wizard) |
| 🔒 **Dependency Vulnerability Scan** | OWASP Dependency-Check — opt-in `mvn verify -Psecurity`, HTML+JSON report at `target/dependency-check-report.html`. Report-only by default (`failBuildOnCVSS=11`); pass `-DfailBuildOnCVSS=7` to gate a build on High/Critical CVEs once the team's ready to enforce it |
| 🔁 **Resilience** | Auto-retry on failure (`RetryAnalyzer`), human-like pacing, auto screenshot, page-source dump on locator failure, self-healing locators (`SelfHealingEngine` — automatic DOM-similarity recovery on every page object with an opt-in visual/screenshot-hash fallback, `SmartLocator` for explicit hand-picked fallbacks) |
| 🐳 **Local Grid** | `docker-compose.yml` — Selenium Hub + Chrome/Firefox/Edge nodes with live noVNC viewing |
| 🔄 **CI/CD** | Jenkinsfile · `.github/workflows/github-ci.yml` · `.gitlab-ci.yml` (all three included and runnable as-is, including a dedicated mobile/Appium job in each) |

---

## 🚀 Quick Start

```bash
# 1. Clone and enter the project
git clone <repo-url> && cd selenium-automation-framework

# 2. Run the demoqa smoke suite (fastest sanity check — Chrome, visible browser)
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-smoke.xml

# 3. Open the report
open target/extent-reports/demoqa-report.html   # macOS
# or: xdg-open target/extent-reports/demoqa-report.html   # Linux
```

> [!TIP]
> Prefer not to install Chrome/Firefox/Edge locally? Skip straight to [🐳 Running Against a Dockerized Selenium Grid](docs/configuration.md#-running-against-a-dockerized-selenium-grid).

---

## 📋 Table of Contents

- [⚡ At a Glance](#-at-a-glance)
- [🚀 Quick Start](#-quick-start)
- [⚙️ Tech Stack](#%EF%B8%8F-tech-stack)
- [🗂️ Project Structure](#%EF%B8%8F-project-structure)
- [🧬 Module Map](#-module-map--how-the-pieces-connect)
- [🚀 Running Tests Locally](#-running-tests-locally)
- [🧭 Conventions Cheatsheet](CONVENTIONS.md) — quick "how do I do X here" reference: writing a Page Object/Test, logging, config, reports, CI

**Deep dives (in `/docs`):**

| Guide | What's inside |
|---|---|
| 📐 [Architecture & Design](docs/architecture.md) | How a test runs, core files, page-object pattern, key Selenium concepts |
| 🥒 [BDD / Cucumber](BDD.md) | Gherkin features for web, mobile and API with one shared set of no-code steps, tags, hooks, CI and reports |
| 🧪 [Testing Guide](docs/testing-guide.md) | Retry/resilience, coverage, REST API tests, keyword/data-driven testing, accessibility/visual/perf testing, mobile, smoke vs regression |
| 🧩 [CAPTCHA Solver](docs/CAPTCHA_SOLVER.md) | Automatic + keyword-driven CAPTCHA solving, setup (local/Docker/CI), how it's wired into every test style |
| 🤖 [AI Features](docs/AI_FEATURES.md) | AI-assisted self-healing, AI root-cause failure analysis, AI-augmented bug crawler — model choice, config, usage |
| ✉️ [E-mail report & license compliance](docs/EMAIL_AND_LICENSE.md) | Opt-in e-mail of the run summary + reports (SMTP, dry-run mode), and an offline dependency-license scan against `license-policy.properties` — config, CI wiring, safety notes |
| 📨 [Telegram report, author/category, browser info](docs/TELEGRAM_REPORT.md) | Opt-in Telegram message + report upload after a run (dry-run mode), `@FrameworkAnnotation` author/category in the Extent report, and the `BrowserInfoUtils` helper |
| ⚙️ [Configuration & Environments](docs/configuration.md) | `global.properties`, Dockerized Selenium Grid |
| 🖥️ [Automation Console (Dashboard)](docs/dashboard.md) | Local web UI to toggle sites/tests and view the last run's results — no Java/Maven needed |
| 📈 [Reports & Code Quality](docs/reports-and-quality.md) | Test reports, JaCoCo coverage, Checkstyle |
| 🔄 [CI/CD Pipelines](docs/ci-cd.md) | Jenkins, GitHub Actions, GitLab CI |
| ➕ [Extending the Framework](docs/extending.md) | Adding a new site, debugging a live site redesign |
| 🩹 [Troubleshooting & Glossary](docs/troubleshooting.md) | Common errors and fixes, glossary |
| 🎯 [Test Impact Analysis](docs/TEST_IMPACT_ANALYSIS.md) | Run only the tests a change actually affects — design, CLI usage, CI wiring |
| 🗺️ [Roadmap](docs/roadmap.md) | Suggestions and planned work |

- [🤝 Contributing](#-contributing)
- [📜 License](#-license)

---

## ⚙️ Tech Stack

| Tool | Version | Purpose |
|---|---|---|
| Java | 17 | Programming language |
| Selenium | 4.50.0 | Browser automation |
| TestNG | 7.12.0 | Test runner, retry, grouping (`smoke`/`regression`/`accessibility`/`visual`) |
| Maven | 3.9+ | Build and dependency management |
| Allure | 2.27.0 (libraries) · 2.39.0 (report generator) | Interactive test report with history/trends |
| ExtentReports | 5.1.2 | Self-contained HTML test report |
| Rest-Assured | 5.4.0 | Pure-HTTP API testing (Book Store REST flow) |
| Apache POI | 5.5.1 | Reads/writes the `.xlsx` data-driven format |
| OpenCSV | 5.12.0 | Reads the `.csv` data-driven format |
| Jackson | 2.22.3 | Reads the `.json` data-driven format |
| SnakeYAML | 2.7 | Reads the `.yaml` data-driven format |
| axe-core (Deque) | 4.13.0 | Accessibility (WCAG/GIGW-adjacent) scanning — `AccessibilityUtils` |
| AShot | 1.5.4 | Pixel-level visual regression screenshots/diffing — `VisualRegressionUtils` |
| Appium Java Client | 10.1.1 | Mobile automation (Android/iOS) — `com.automation.mobile` |
| JMeter (via `jmeter-maven-plugin`) | 3.8.0 | Opt-in performance smoke check (`mvn verify -Pperf`) |
| Lombok | 1.18.48 | Boilerplate reduction (`@Getter` etc.) on select POJOs |
| JaCoCo | 0.8.15 | Code coverage instrumentation + HTML report |
| Checkstyle | 3.5.0 (plugin) | Static analysis quality gate, opt-in via `mvn verify` |
| SpotBugs + FindSecBugs | 4.8.6.6 (plugin) / 1.13.0 | SAST security gate, opt-in via `mvn verify` |
| WebDriverManager | 6.4.0 | Automatic browser driver download/version match |
| Docker / Selenium Grid | 4.49.0 images | Optional containerized Chrome/Firefox/Edge nodes |
| Jenkins | Latest | CI/CD pipeline (local or server) |
| GitHub Actions | — | CI/CD pipeline + Allure history on GitHub Pages |
| GitLab CI | Latest | CI/CD pipeline |

---

## 🗂️ Project Structure

```text
selenium-automation-framework/
├── pom.xml                              # Dependencies, plugins and profiles (unit-tests, perf, ...)
├── Jenkinsfile                          # Jenkins CI/CD pipeline
├── .gitlab-ci.yml                       # GitLab CI/CD pipeline
├── .github/                             # GitHub Actions
│   ├── workflows/                       # github-ci.yml (main pipeline) + supply-chain, ZAP, Pages workflows
│   │   └── scripts/                     # Python helpers the workflows call (reports, landing page, notifications)
│   ├── actions/                         # Shared composite actions (setup-java-maven)
│   └── dependabot.yml
├── Dockerfile                           # Image the `tests` service in docker-compose builds
├── Dockerfile.dashboard                 # Small stdlib-only image for the Automation Console
├── docker-compose.yml                   # Selenium Grid (hub + chrome/firefox/edge nodes) + test runner
├── docker-compose.dashboard.yml         # Automation Console service
├── docker-compose.autoscale.yml         # Grid autoscaling variant
├── docker-compose.override.yml.example  # Copy to docker-compose.override.yml for machine-specific port remaps
├── .env.example                         # Copy to .env (git-ignored) and set DASHBOARD_PASSWORD
├── pipeline-config.properties           # Master per-site on/off switch for every CI system
├── test-config.properties               # Per-test on/off switches (applied by TestSelectionListener)
├── quarantine.properties                # Known-flaky tests (mandatory expiry date)
├── license-policy.properties            # Allowed / denied dependency licenses
├── coverage-baseline.properties         # JaCoCo coverage ratchet baseline
├── checkstyle.xml                       # Code-quality ruleset, enforced by `mvn verify`
├── spotbugs-exclude.xml                 # SpotBugs / FindSecBugs exclusions
├── owasp-suppressions.xml               # OWASP dependency-check suppressions
├── README.md                            # This file
├── CONVENTIONS.md                       # Quick "how do I do X here" reference
├── RUNNING.md                           # How to run everything
├── ALL_COMMANDS.md                      # Every command and flag
├── KEYWORD_DRIVEN_TESTING.md            # Deep-dive on the keyword-driven engine
├── RECORD_AND_PLAYBACK.md               # Record a session into a keyword test
├── BDD.md                               # Cucumber/Gherkin guide
├── DOCKER.md                            # Selenium Grid setup in detail
├── PDF_REPORT.md                        # PDF report options
│
├── docs/                                # Topic guides (architecture, testing, CI/CD, dashboard, sharding, ...)
├── perf/
│   └── basic-smoke.jmx                  # JMeter plan for the opt-in `mvn verify -Pperf` smoke check
├── semgrep-rules/                       # Custom Semgrep rules for the dashboard
├── self-healing-data/                   # Local locator cache (git-ignored; created at run time)
├── .githooks/
│   └── pre-commit                       # Installed by Scripts/install-hooks.sh
│
├── Scripts/                             # Shell/Python tooling (site scaffolding, sharding, API runner, audits, ...)
│   ├── new-site.sh                      # Scaffolds config + suites + all 3 testing styles for a new site
│   ├── audit-project.sh                 # Static consistency audit of the whole repo
│   ├── shard-tests.py                   # Duration-balanced test sharding
│   └── dashboard/                       # Automation Console (python3 stdlib only) - see docs/dashboard.md
│
├── testng-suites/                       # TestNG suite files (<site>-smoke / -regression / -safari-* plus feature suites)
│   ├── demoqa-smoke.xml                 # demoqa - quick sanity checks (smoke group)
│   ├── demoqa-regression.xml            # demoqa - full test suite (regression group)
│   ├── demoqa-accessibility.xml         # demoqa - opt-in axe-core scan (accessibility group)
│   ├── demoqa-visual.xml                # demoqa - opt-in AShot visual regression (visual group)
│   ├── saucedemo-smoke.xml              # saucedemo - quick sanity checks
│   ├── saucedemo-regression.xml         # saucedemo - full test suite
│   ├── SAHMAT-smoke.xml                 # SAHMAT - keyword-driven login + forgot-password (smoke)
│   ├── SAHMAT-regression.xml            # SAHMAT - same flows (regression)
│   ├── bdd.xml                          # Generic Cucumber suite (site chosen by -Dsite)
│   ├── api-tests.xml                    # REST API suites (api-*.xml: mocked, spec, postman, contracts, security, rate-limit)
│   ├── mobile-smoke.xml                 # mobile - opt-in Appium smoke check
│   └── mobile-regression.xml            # mobile - opt-in Appium regression
│
└── src/
    ├── main/
    │   ├── resources/                   # recorder.js (browser recorder) and Allure categories.json
    │   └── java/com/automation/         # PRODUCTION code - Page Objects + shared framework
    │       ├── core/                    # SHARED framework - never site-specific
    │       │   ├── base/                # BasePage, DriverProvider
    │       │   ├── config/              # ConfigReader, SiteRegistry
    │       │   ├── driver/              # DriverFactory and browser/binary helpers
    │       │   ├── data/                # Data-driven testing (Excel/CSV/JSON/YAML/ZIP, synthetic data)
    │       │   ├── keyword/             # Keyword-driven engine - see KEYWORD_DRIVEN_TESTING.md
    │       │   ├── recorder/            # Record & playback - see RECORD_AND_PLAYBACK.md
    │       │   ├── selfhealing/         # Self-healing locators (see docs/architecture.md)
    │       │   ├── ai/                  # Optional LLM helpers (failure analysis, locator healing) - docs/AI_FEATURES.md
    │       │   ├── crawler/             # Site crawler / bug finder
    │       │   ├── report/              # Extent, Allure environment, PDF report
    │       │   ├── mail/                # E-mail report - docs/EMAIL_AND_LICENSE.md
    │       │   ├── telegram/            # Telegram report - docs/TELEGRAM_REPORT.md
    │       │   ├── license/             # Dependency license scan
    │       │   ├── tia/                 # Test impact analysis - docs/TEST_IMPACT_ANALYSIS.md
    │       │   ├── coverage/            # Per-test coverage map
    │       │   ├── retention/           # Artifact retention cleaner
    │       │   ├── components/          # Reusable UI components (date picker, modal)
    │       │   ├── db/                  # Read-only JDBC client
    │       │   ├── annotations/         # @FrameworkAnnotation (author/category)
    │       │   ├── exceptions/          # Framework exception types
    │       │   ├── budget/              # Performance-budget samples
    │       │   └── utils/               # HumanActions, screenshots, SmartLocator, CAPTCHA, accessibility, visual diff
    │       ├── sites/                   # SITE-SPECIFIC Page Objects only
    │       │   ├── demoqa/pages/        # 32 Page Objects - Elements, Forms, Widgets, Interactions, Book Store
    │       │   └── saucedemo/pages/     # LoginPage - used by 3 different test styles
    │       ├── mobile/                  # Mobile (Appium) module - see mobile/README.md
    │       └── template/                # TemplatePage - worked example of every convention
    │
    └── test/
        ├── java/com/automation/
        │   ├── sites/                   # Site tests and shared TestNG plumbing
        │   │   ├── core/                # BaseTest, KeywordTestBase, BaseApiTest
        │   │   ├── listeners/           # TestListener, RetryListener/RetryAnalyzer, quarantine, post-run report listener
        │   │   ├── demoqa/              # 39 test classes under tests/ (plus api/, perf/, core/)
        │   │   ├── saucedemo/tests/     # Classic, data-driven, keyword-driven and recorded login tests
        │   │   ├── sahmat/tests/        # Keyword-driven login + forgot-password
        │   │   ├── jsonplaceholder/     # Public REST API example (tests/ and perf/)
        │   │   └── apitest/tests/       # No-code API spec runner
        │   ├── core/                    # Test-scope framework: api, contract, mock, perf, budget, verify, quarantine, db, ...
        │   ├── bdd/                     # Cucumber hooks, runner, steps
        │   ├── mobile/                  # Mobile test classes - mirrors sites/
        │   └── template/                # TemplateTest - worked example (never runs)
        └── resources/
            ├── config/                  # global.properties + one <site>.properties per site (+ .example templates)
            ├── objectrepository/        # Keyword-engine locators per site
            ├── testdata/                # login.csv/.json/.xlsx/.yaml/.zip plus keyword/ CSV scripts
            ├── features/                # Cucumber .feature files
            ├── apitests/                # No-code API specs (YAML/JSON/CSV)
            ├── schemas/                 # JSON schemas for API response validation
            ├── contracts/               # Consumer contracts (Pact-compatible)
            ├── i18n/                    # Message bundles
            ├── META-INF/services/       # ServiceLoader registration of TestNG listeners
            ├── visual-baselines/        # AShot baselines
            ├── log4j2.xml               # Logging backend config
            ├── logging.properties       # Silences noisy Selenium/CDP warnings
            └── allure.properties
```

> [!NOTE]
> **Several modules live here, not one.** `demoqa` is the deep Page-Object-Model suite (Elements/Forms/Widgets/Interactions/Book Store, UI + REST), and also carries the accessibility/visual-regression opt-in suites. `saucedemo` is smaller by page count but demonstrates the same login flow three different ways — plain, data-driven, and keyword-driven — as a working reference for whichever style a new test suite needs. `SAHMAT` is a keyword-driven module for a staging portal's login and forgot-password flows (one consolidated `LoginAndForgotPasswordKeywordTest`, CAPTCHA handling configured per site in `SAHMAT.properties` — see [CAPTCHA Solver](docs/CAPTCHA_SOLVER.md)). `mobile` is a separate Appium module for Android/iOS app testing, run with `-Dsite=mobile` rather than a browser. See [Keyword-Driven & Data-Driven Testing](docs/testing-guide.md#-keyword-driven--data-driven-testing) and [Mobile Testing (Appium)](docs/testing-guide.md#-mobile-testing-appium) in the Testing Guide.

### 🧬 Module Map — how the pieces connect

```mermaid
%%{init: {"theme": "base", "themeVariables": {"background":"#ffffff","primaryColor":"#1E293B","primaryTextColor":"#ffffff","primaryBorderColor":"#0F172A","lineColor":"#334155","clusterBkg":"#F8FAFC","clusterBorder":"#94A3B8"}, "flowchart": {"htmlLabels": true, "nodeSpacing": 40, "rankSpacing": 55, "padding": 12}}}%%
flowchart LR
    subgraph CORE["🧩 core — shared framework"]
        direction TB
        CFG["ConfigReader"]
        DRV["DriverFactory"]
        KW["Keyword Engine"]
        DATA["DataProvider"]
        UTIL["Screenshot · SmartLocator<br/>SelfHealingEngine<br/>Accessibility · Visual"]
        CFG ~~~ DRV ~~~ KW ~~~ DATA ~~~ UTIL
    end

    subgraph WEB["🌐 sites — browser tests"]
        direction TB
        DQ["demoqa<br/>32 pages · 39 tests"]
        SD["saucedemo<br/>3 test styles"]
        DQ ~~~ SD
    end

    subgraph MOB["📱 mobile — Appium"]
        direction TB
        SET["Settings app example"]
    end

    subgraph OUT["📊 reports"]
        direction TB
        ALR["Allure"]
        EXT["Extent"]
        ALR ~~~ EXT
    end

    CORE --> WEB
    CORE --> MOB
    WEB --> OUT
    MOB --> OUT

    classDef core fill:#1E293B,stroke:#1E293B,color:#ffffff,stroke-width:1px,rx:6,ry:6
    classDef web fill:#0F766E,stroke:#0F766E,color:#ffffff,stroke-width:1px,rx:6,ry:6
    classDef mob fill:#6D28D9,stroke:#6D28D9,color:#ffffff,stroke-width:1px,rx:6,ry:6
    classDef out fill:#B45309,stroke:#B45309,color:#ffffff,stroke-width:1px,rx:6,ry:6

    class CFG,DRV,KW,DATA,UTIL core
    class DQ,SD web
    class SET mob
    class ALR,EXT out

    style CORE fill:#F8FAFC,stroke:#334155,stroke-width:1.5px,color:#0F172A,font-weight:bold
    style WEB fill:#F0FDFA,stroke:#0F766E,stroke-width:1.5px,color:#0F172A,font-weight:bold
    style MOB fill:#F5F3FF,stroke:#6D28D9,stroke-width:1.5px,color:#0F172A,font-weight:bold
    style OUT fill:#FFFBEB,stroke:#B45309,stroke-width:1.5px,color:#0F172A,font-weight:bold
```

Every site/mobile module leans on the same `core` — no test class ever re-implements config loading, driver creation, retries, or reporting; it just extends `BaseTest`/`MobileBaseTest` and gets all of it for free. That's what makes [➕ Adding a New Site](docs/extending.md#-adding-a-new-site--auto-configured-across-all-3-testing-styles) a one-command operation instead of a copy-paste job.

---

## 🚀 Running Tests Locally

### ✅ Prerequisites
- Java 17 — `java -version`
- Maven 3.9+ — `mvn -version`
- Chrome/Firefox/Edge browser installed (or use the [Docker Grid](docs/configuration.md#-running-against-a-dockerized-selenium-grid) instead)

### Commands

```bash
# Smoke suite — quick sanity check
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-smoke.xml

# Full regression suite
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-regression.xml

# Single test class only
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-regression.xml -Dtest=ButtonsTest

# Different browser
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-regression.xml -Dbrowser=firefox

# Safari (macOS only — run `safaridriver --enable` once first, and use the
# dedicated *-safari-*.xml suite, which is parallel="none"; see docs/configuration.md#-safari)
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-safari-regression.xml -Dbrowser=safari

# Headless — no browser window
mvn test -Dsite=demoqa -DsuiteXmlFile=testng-suites/demoqa-regression.xml -Dheadless=true

# Slow mode — watch every action clearly
mvn test -Dhuman.pause.min=2000 -Dhuman.pause.max=3000 -Dtest=ButtonsTest

# Fast mode — disable all pauses
mvn test -Dhuman.pause.enabled=false -DsuiteXmlFile=testng-suites/demoqa-smoke.xml

# BDD (Cucumber) — scenarios tagged @<site> in src/test/resources/features (see BDD.md)
mvn test -Dsite=saucedemo -DsuiteXmlFile=testng-suites/bdd.xml
mvn test -Dsite=saucedemo -DsuiteXmlFile=testng-suites/bdd.xml -Dcucumber.filter.tags="@smoke"
mvn test -Dsite=jsonplaceholder -DsuiteXmlFile=testng-suites/bdd.xml          # API scenarios, no browser
mvn test -Dsite=mobile -DsuiteXmlFile=testng-suites/bdd-mobile.xml            # needs Appium + a device/emulator
```

---

## 🤝 Contributing

This started as a personal/portfolio framework, but it's structured to take contributions cleanly:

1. **Before opening a PR**, run the gates locally — `mvn test` (must pass), `mvn verify -Punit-tests` (JUnit 5 unit tests) and `mvn verify` (Checkstyle; see [🧹 Code Quality — Checkstyle](docs/reports-and-quality.md#-code-quality--checkstyle)). CI runs the browser suites and the unit-tests job on every push, so a local `verify` can still flag a style warning CI treats as soft; that is expected, not a false positive.
2. **New site?** Use `Scripts/new-site.sh` rather than hand-rolling config — see [➕ Adding a New Site](docs/extending.md#-adding-a-new-site--auto-configured-across-all-3-testing-styles).
3. **New Page Object method?** Route clicks/types through `HumanActions`, not raw `WebElement` calls — that's what keeps every action showing up as an Allure step for free.
4. **Bug fixes**, especially ones like the DemoQA `200`-vs-`204` mismatch in [Common Errors and Fixes](docs/troubleshooting.md#-common-errors-and-fixes), are exactly the kind of PR this project wants — a one-line fix plus a one-line addition to that table so the next person doesn't re-discover it the hard way.

> [!IMPORTANT]
> Keep PRs scoped to one concern (one bug, one site, one feature) — this project's commit history is meant to be a readable log of *why* things are the way they are, not just *what* changed, so a PR description that explains the "why" is worth as much as the diff itself.

---

## 📜 License

MIT — see [`LICENSE`](LICENSE). Use freely for learning, portfolio, and real-world QA practice.

<div align="center">

<sub>⬆️ <a href="#-selenium-automation-framework">Back to top</a></sub>

</div>
