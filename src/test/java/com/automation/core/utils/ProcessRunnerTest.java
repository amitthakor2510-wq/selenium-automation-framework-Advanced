package com.automation.core.utils;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.DisabledOnOs;
import org.junit.jupiter.api.condition.OS;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Uses plain POSIX tools (sh, sleep), so it is skipped on Windows. */
@DisabledOnOs(OS.WINDOWS)
class ProcessRunnerTest {

    @Test
    void capturesStdoutStderrAndExitCode() throws IOException, InterruptedException {
        ProcessRunner.Result r = ProcessRunner.run(
            List.of("sh", "-c", "echo out; echo err >&2; exit 3"), null, null, Duration.ofSeconds(10), false);

        assertEquals(3, r.exitCode());
        assertEquals("out", r.output().trim());
        assertEquals("err", r.stderr().trim());
        assertFalse(r.timedOut());
    }

    @Test
    void mergeStderrInterleavesIntoOutput() throws IOException, InterruptedException {
        ProcessRunner.Result r = ProcessRunner.run(
            List.of("sh", "-c", "echo err >&2"), null, null, Duration.ofSeconds(10), true);

        assertTrue(r.output().contains("err"));
        assertEquals("", r.stderr());
    }

    @Test
    void aHungProcessIsKilledAtTheTimeout() throws IOException, InterruptedException {
        long start = System.nanoTime();
        // "sleep" is a child of the shell: the whole tree must go, otherwise the pipe stays open
        ProcessRunner.Result r = ProcessRunner.run(
            List.of("sh", "-c", "sleep 60; echo never"), null, null, Duration.ofSeconds(1), false);
        long elapsedSec = Duration.ofNanos(System.nanoTime() - start).toSeconds();

        assertTrue(r.timedOut());
        assertEquals(-1, r.exitCode());
        assertTrue(elapsedSec < 20, "should return soon after the 1s timeout, took " + elapsedSec + "s");
    }

    @Test
    void extraEnvReachesTheChildWithoutBeingOnTheCommandLine() throws IOException, InterruptedException {
        ProcessRunner.Result r = ProcessRunner.run(
            List.of("sh", "-c", "printf %s \"$TOP_SECRET\""), null, Map.of("TOP_SECRET", "s3cr3t"),
            Duration.ofSeconds(10), false);

        assertEquals("s3cr3t", r.output());
    }
}
