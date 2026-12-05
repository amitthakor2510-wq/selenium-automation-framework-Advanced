package com.automation.core.tia;

import com.automation.core.utils.ProcessRunner;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Wraps {@code git diff --name-status} (plus {@code git ls-files --others} for brand-new,
 * not-yet-tracked files, which {@code git diff} never reports) to produce the raw list of
 * {@link ChangedFile} the rest of TIA classifies and maps back to tests.
 */
public final class GitDiffReader {

    /**
     * A git revision as used by this tool: branch/tag/sha plus the usual {@code ~ ^ @{} :} suffixes.
     * Must not start with "-", otherwise git would read it as an OPTION (e.g. {@code --output=file}).
     */
    private static final Pattern SAFE_REF = Pattern.compile("[A-Za-z0-9._/~^@{}:+][A-Za-z0-9._/~^@{}:+-]{0,199}");

    /** Hard limit for any single git call; override with -Dtia.git.timeoutSec=N. */
    private static final int DEFAULT_TIMEOUT_SEC = 60;

    private final Path repoRoot;
    private final Duration timeout;

    public GitDiffReader(Path repoRoot) {
        this(repoRoot, Duration.ofSeconds(Math.max(1, Integer.getInteger("tia.git.timeoutSec", DEFAULT_TIMEOUT_SEC))));
    }

    public GitDiffReader(Path repoRoot, Duration timeout) {
        this.repoRoot = repoRoot;
        this.timeout = timeout;
    }

    /**
     * Diffs {@code base} against {@code head}. If {@code head} is null/blank, diffs base
     * against the current working tree — i.e. "everything I've changed so far, committed
     * or not" — which is the useful mode for a developer iterating locally. In CI, pass
     * both (e.g. {@code origin/main} and the PR's merge commit) for a fixed comparison.
     */
    public List<ChangedFile> diff(String base, String head) throws IOException, InterruptedException {
        requireSafeRef("base", base);
        requireSafeRef("head", head);
        List<String> cmd = new ArrayList<>();
        cmd.add("git");
        cmd.add("diff");
        cmd.add("--no-color");
        cmd.add("--find-renames");
        cmd.add("--name-status");
        if (base != null && !base.isBlank()) {
            if (head != null && !head.isBlank()) {
                cmd.add(base + "..." + head);
            } else {
                cmd.add(base);
            }
        }
        return parseNameStatus(run(cmd));
    }

    /** Rejects blank-is-fine (null/blank means "not given") but any value git could mistake for an option. */
    static void requireSafeRef(String name, String ref) {
        if (ref == null || ref.isBlank()) {
            return;
        }
        if (!SAFE_REF.matcher(ref).matches()) {
            throw new IllegalArgumentException("Unsafe git ref for '" + name + "': '" + ref
                + "' (letters, digits and . _ / ~ ^ @ { } : + - only, and it must not start with '-')");
        }
    }

    /** Files that are new and not yet tracked/committed at all — {@code git diff} never reports these. */
    public List<ChangedFile> untracked() throws IOException, InterruptedException {
        List<String> lines = run(List.of("git", "ls-files", "--others", "--exclude-standard"));
        List<ChangedFile> out = new ArrayList<>();
        for (String line : lines) {
            if (!line.isBlank()) {
                out.add(new ChangedFile(line.trim(), null, ChangeType.ADDED));
            }
        }
        return out;
    }

    static List<ChangedFile> parseNameStatus(List<String> lines) {
        List<ChangedFile> out = new ArrayList<>();
        for (String line : lines) {
            if (line.isBlank()) {
                continue;
            }
            String[] parts = line.split("\t");
            if (parts.length < 2) {
                continue;
            }
            ChangeType type = classify(parts[0]);
            if (type == ChangeType.RENAMED && parts.length >= 3) {
                out.add(new ChangedFile(parts[2], parts[1], type));
            } else {
                out.add(new ChangedFile(parts[1], null, type));
            }
        }
        return out;
    }

    private static ChangeType classify(String status) {
        char c = status.isEmpty() ? '?' : status.charAt(0);
        return switch (c) {
            case 'A' -> ChangeType.ADDED;
            case 'D' -> ChangeType.DELETED;
            case 'R' -> ChangeType.RENAMED;
            // M(odified), C(opied), T(ypechange), U(nmerged) — all handled the same,
            // conservative way: treat as a modification of an existing file.
            default -> ChangeType.MODIFIED;
        };
    }

    private List<String> run(List<String> cmd) throws IOException, InterruptedException {
        ProcessRunner.Result result = ProcessRunner.run(cmd, repoRoot, null, timeout, false);
        if (result.timedOut()) {
            throw new IOException("git command timed out after " + timeout.toSeconds() + "s (process killed): " + cmd
                + (result.stderr().isBlank() ? "" : "\n" + result.stderr()));
        }
        if (result.exitCode() != 0) {
            throw new IOException("git command failed (exit " + result.exitCode() + "): " + cmd
                + (result.stderr().isBlank() ? "" : "\n" + result.stderr()));
        }
        return result.output().lines().toList();
    }
}
