package com.automation.core.data.readers;

import com.automation.core.data.DataRow;
import com.automation.core.exceptions.DataFileException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Real zip files on disk, read back through the real registry. Guards the macOS case: Finder/zip
 * add "__MACOSX/._login.csv" shadow entries that end in ".csv" but are binary metadata.
 */
class ZipDataFileReaderTest {

    private final DataFileReaderRegistry registry = new DataFileReaderRegistry();

    @Test
    void macOsMetadataEntriesAreIgnored(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("data.zip").toFile();
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            put(out, "login.csv", "user,pass\nalice,pw1\nbob,pw2\n");
            put(out, "__MACOSX/._login.csv", "\u0000\u0005\u0016\u0007 not really csv");
            put(out, "nested/._other.csv", "\u0000\u0005\u0016\u0007 not really csv");
        }

        List<DataRow> rows = registry.readAll(zip);

        assertEquals(2, rows.size());
        assertEquals("alice", rows.get(0).getRequired("user"));
        assertEquals("bob", rows.get(1).getRequired("user"));
    }

    @Test
    void rowIndicesAreUniqueAcrossFilesInTheZip(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("data.zip").toFile();
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            put(out, "a.csv", "user\none\ntwo\n");
            put(out, "b.csv", "user\nthree\n");
        }

        List<DataRow> rows = registry.readAll(zip);

        assertEquals(3, rows.size());
        assertEquals(1, rows.get(0).getRowIndex());
        assertEquals(2, rows.get(1).getRowIndex());
        assertEquals(3, rows.get(2).getRowIndex());
    }

    /** 51 MB of zeros deflates to ~50 KB, so this is a cheap zip bomb - it must be refused, not extracted. */
    @Test
    void oversizedEntryIsRefused(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("bomb.zip").toFile();
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            out.putNextEntry(new ZipEntry("big.csv"));
            byte[] chunk = new byte[1024 * 1024];
            for (int i = 0; i < 51; i++) {
                out.write(chunk);
            }
            out.closeEntry();
        }

        assertThrows(DataFileException.class, () -> registry.readAll(zip));
    }

    /** Thousands of tiny entries are the other classic zip bomb - they must be refused by count alone. */
    @Test
    void tooManyEntriesAreRefused(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("many.zip").toFile();
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            for (int i = 0; i < 6; i++) {
                put(out, "notes" + i + ".txt", "ignored"); // unsupported type: counted, never extracted
            }
        }

        withLimit("data.zip.maxEntries", "5", () -> {
            DataFileException e = assertThrows(DataFileException.class, () -> registry.readAll(zip));
            assertTrue(String.valueOf(e.getCause().getMessage()).contains("more than 5 entries"));
        });
    }

    @Test
    void entryCountAtTheLimitIsAccepted(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("exact.zip").toFile();
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            put(out, "a.csv", "user\none\n");
            put(out, "b.csv", "user\ntwo\n");
        }

        withLimit("data.zip.maxEntries", "2", () -> assertEquals(2, registry.readAll(zip).size()));
    }

    /** Each entry is under the per-entry cap; together they exceed the total-size cap. */
    @Test
    void totalExtractedSizeIsCapped(@TempDir Path tempDir) throws IOException {
        File zip = tempDir.resolve("total.zip").toFile();
        String header = "user\n";
        String row = "x".repeat(1023) + "\n";
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip.toPath()))) {
            for (int file = 0; file < 3; file++) {           // 3 files x ~700 KB = ~2.1 MB
                out.putNextEntry(new ZipEntry("part" + file + ".csv"));
                out.write(header.getBytes(StandardCharsets.UTF_8));
                for (int i = 0; i < 700; i++) {
                    out.write(row.getBytes(StandardCharsets.UTF_8));
                }
                out.closeEntry();
            }
        }

        withLimit("data.zip.maxTotalMb", "1", () -> {
            DataFileException e = assertThrows(DataFileException.class, () -> registry.readAll(zip));
            assertTrue(String.valueOf(e.getCause().getMessage()).contains("allowed total size"));
        });
    }

    private static void withLimit(String key, String value, Runnable body) {
        String previous = System.getProperty(key);
        System.setProperty(key, value);
        try {
            body.run();
        } finally {
            if (previous == null) {
                System.clearProperty(key);
            } else {
                System.setProperty(key, previous);
            }
        }
    }

    private static void put(ZipOutputStream out, String name, String content) throws IOException {
        out.putNextEntry(new ZipEntry(name));
        out.write(content.getBytes(StandardCharsets.UTF_8));
        out.closeEntry();
    }
}
