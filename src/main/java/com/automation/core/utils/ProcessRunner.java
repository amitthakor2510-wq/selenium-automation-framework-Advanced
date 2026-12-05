package com.automation.core.utils;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Runs an external command with a hard wall-clock timeout and returns its output.
 *
 * <p>Why this exists: {@code new ProcessBuilder(..).start()} followed by "read stdout to EOF, then
 * {@code waitFor()}" has two traps - the read blocks for as long as the child keeps its stdout open
 * (so a hung child never reaches the timeout), and a full, unread stderr pipe can deadlock the
 * child. Here stdout and stderr are drained on their own daemon threads while the calling thread
 * waits with a deadline; on timeout the whole process tree (e.g. newman's node children) is killed.
 */
public final class ProcessRunner {

    private ProcessRunner() {
    }

    /**
     * @param exitCode the process exit code, or -1 when it could not be started / was killed on timeout
     * @param output   stdout (plus stderr when {@code mergeStderr}); never null
     * @param stderr   stderr alone ("" when merged into {@code output})
     * @param timedOut true when the timeout elapsed and the process tree was killed
     */
    public record Result(int exitCode, String output, String stderr, boolean timedOut) {
    }

    /**
     * @param command     command and arguments (never a single shell string)
     * @param workingDir  working directory, or null for the JVM's
     * @param extraEnv    extra environment variables for the child only, or null - the way to hand it
     *                    a secret without putting the secret on the command line (visible in {@code ps})
     * @param timeout     hard limit for the whole run
     * @param mergeStderr true to interleave stderr into the returned {@code output}
     * @throws IOException if the process could not be started
     */
    public static Result run(List<String> command, Path workingDir, Map<String, String> extraEnv,
                             Duration timeout, boolean mergeStderr) throws IOException, InterruptedException {
        ProcessBuilder builder = new ProcessBuilder(command).redirectErrorStream(mergeStderr);
        if (workingDir != null) {
            builder.directory(workingDir.toFile());
        }
        if (extraEnv != null) {
            builder.environment().putAll(extraEnv);
        }
        Process process = builder.start();
        process.getOutputStream().close(); // the child never gets stdin: a prompt must fail, not hang

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ByteArrayOutputStream err = new ByteArrayOutputStream();
        Thread outDrain = drain(process.getInputStream(), out, "process-stdout-drain");
        Thread errDrain = mergeStderr ? null : drain(process.getErrorStream(), err, "process-stderr-drain");

        boolean finished;
        try {
            finished = process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            kill(process);
            Thread.currentThread().interrupt();
            throw e;
        }
        if (!finished) {
            kill(process);
        }
        // Once the process (tree) is gone the pipes close and the drains end promptly.
        outDrain.join(5000);
        if (errDrain != null) {
            errDrain.join(5000);
        }
        return new Result(finished ? process.exitValue() : -1,
            out.toString(StandardCharsets.UTF_8), err.toString(StandardCharsets.UTF_8), !finished);
    }

    /** Kills the process and every descendant (newman spawns node; git can spawn helpers). */
    private static void kill(Process process) {
        process.descendants().forEach(ProcessHandle::destroyForcibly);
        process.destroyForcibly();
    }

    private static Thread drain(InputStream in, ByteArrayOutputStream sink, String name) {
        Thread t = new Thread(() -> {
            try (in) {
                in.transferTo(sink);
            } catch (IOException ignored) {
                // Best-effort: the stream closes when the process is killed.
            }
        }, name);
        t.setDaemon(true);
        t.start();
        return t;
    }
}
