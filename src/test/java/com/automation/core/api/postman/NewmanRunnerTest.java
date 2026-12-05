package com.automation.core.api.postman;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.DisabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Runs {@link NewmanRunner} against a fake "newman" shell script that records what it was given, so
 * no real Newman is needed. Guards two properties: secrets never appear in the argument list, and
 * the temporary environment file that carries them is gone once the run is over.
 */
@DisabledOnOs(OS.WINDOWS)
class NewmanRunnerTest {

    @AfterEach
    void clearConfig() {
        System.clearProperty("postman.newman.path");
        System.clearProperty("postman.newmanTimeoutSec");
    }

    private Path fakeNewman(Path dir) throws IOException {
        Path script = dir.resolve("fake-newman.sh");
        Files.writeString(script, """
            #!/bin/sh
            # record every argument, and keep a copy of the -e environment file while it still exists
            printf '%s\\n' "$@" > "$(dirname "$0")/args.txt"
            while [ $# -gt 0 ]; do
              if [ "$1" = "-e" ]; then cp "$2" "$(dirname "$0")/env-copy.json"; echo "$2" > "$(dirname "$0")/env-path.txt"; fi
              shift
            done
            exit 0
            """);
        Files.setPosixFilePermissions(script, Set.of(
            java.nio.file.attribute.PosixFilePermission.OWNER_READ,
            java.nio.file.attribute.PosixFilePermission.OWNER_WRITE,
            java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
        return script;
    }

    @Test
    void variablesGoInATemporaryEnvironmentFileNotOnTheCommandLine(@TempDir Path dir) throws IOException {
        System.setProperty("postman.newman.path", fakeNewman(dir).toString());
        Path collection = dir.resolve("api.postman_collection.json");
        Files.writeString(collection, "{}");

        NewmanRunner.run(collection, null, Map.of("token", "s3cr3t-value"), dir.resolve("reports"));

        String args = Files.readString(dir.resolve("args.txt"));
        assertFalse(args.contains("s3cr3t-value"), "secret leaked onto the command line: " + args);
        assertFalse(args.contains("--env-var"));
        assertTrue(Files.readString(dir.resolve("env-copy.json")).contains("s3cr3t-value"),
            "newman should have been handed the variable through its -e file");
        Path usedEnvFile = Path.of(Files.readString(dir.resolve("env-path.txt")).trim());
        assertFalse(Files.exists(usedEnvFile), "temporary environment file must be deleted after the run");
    }

    @Test
    void variablesAreMergedIntoTheGivenEnvironmentFile(@TempDir Path dir) throws IOException {
        System.setProperty("postman.newman.path", fakeNewman(dir).toString());
        Path collection = dir.resolve("api.postman_collection.json");
        Files.writeString(collection, "{}");
        Path environment = dir.resolve("qa.postman_environment.json");
        Files.writeString(environment,
            "{\"name\":\"qa\",\"values\":[{\"key\":\"baseUrl\",\"value\":\"old\",\"enabled\":true},"
                + "{\"key\":\"keep\",\"value\":\"me\",\"enabled\":true}]}");

        NewmanRunner.run(collection, environment, Map.of("baseUrl", "https://new.example"), dir.resolve("reports"));

        String merged = Files.readString(dir.resolve("env-copy.json"));
        assertTrue(merged.contains("https://new.example"));
        assertFalse(merged.contains("\"old\""));
        assertTrue(merged.contains("\"keep\""));
        assertTrue(Files.readString(environment).contains("\"old\""), "the original file must not be modified");
    }

    @Test
    void aHungNewmanIsKilledAndReportedAsATimeout(@TempDir Path dir) throws IOException {
        Path script = dir.resolve("hang-newman.sh");
        Files.writeString(script, "#!/bin/sh\nsleep 60\n");
        script.toFile().setExecutable(true);
        System.setProperty("postman.newman.path", script.toString());
        System.setProperty("postman.newmanTimeoutSec", "1");
        Path collection = dir.resolve("api.postman_collection.json");
        Files.writeString(collection, "{}");

        NewmanRunner.Result result = NewmanRunner.run(collection, null, Map.of(), dir.resolve("reports"));

        assertFalse(result.passed());
        assertTrue(Files.readString(result.consoleLog()).contains("timed out"));
    }
}
