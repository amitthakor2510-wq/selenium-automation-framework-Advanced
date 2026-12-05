package com.automation.core.data.readers;

import com.automation.core.config.ConfigReader;
import com.automation.core.data.DataRow;
import com.automation.core.exceptions.DataFileException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Reads all supported files (.xlsx, .xls, .csv, .json) inside a ZIP archive
 * and combines their rows into one list. Delegates each extracted entry
 * back through DataFileReaderRegistry instead of duplicating per-format
 * parsing logic here.
 */
public class ZipDataFileReader implements DataFileReader {

    private static final Logger logger = LoggerFactory.getLogger(ZipDataFileReader.class);

    /** Most entries (files AND folders, supported or not) one ZIP may hold; override with data.zip.maxEntries. */
    private static final int DEFAULT_MAX_ENTRIES = 1000;
    /** Most bytes extracted from all entries together, in MB; override with data.zip.maxTotalMb. */
    private static final int DEFAULT_MAX_TOTAL_MB = 200;

    private final DataFileReaderRegistry registry;

    public ZipDataFileReader(DataFileReaderRegistry registry) {
        this.registry = registry;
    }

    @Override
    public List<DataRow> read(File zipFile) {
        List<DataRow> allRows = new ArrayList<>();
        int maxEntries = Math.max(1, ConfigReader.getInt("data.zip.maxEntries", DEFAULT_MAX_ENTRIES));
        long maxTotalBytes = Math.max(1, ConfigReader.getInt("data.zip.maxTotalMb", DEFAULT_MAX_TOTAL_MB))
            * 1024L * 1024L;
        long totalBytes = 0;
        int entryCount = 0;

        try (ZipInputStream zis = new ZipInputStream(new FileInputStream(zipFile))) {
            ZipEntry entry;

            // Running counter for globally-unique row indices across all files
            // in the zip. NOTE: previously this used an accumulated
            // "rowOffset += rows.size()", which is wrong whenever a source
            // file skips blank rows — getRowIndex() reflects the row's real
            // position in its sheet/CSV, so adding a row *count* (not the max
            // index actually consumed) can produce duplicate/misleading row
            // numbers across files. A simple running counter avoids that.
            int runningIndex = 0;

            while ((entry = zis.getNextEntry()) != null) {
                // Counted before anything is skipped: a zip bomb can be thousands of tiny or empty
                // entries that never reach the extraction code below.
                if (++entryCount > maxEntries) {
                    throw new IOException("ZIP holds more than " + maxEntries + " entries - refusing to read it"
                        + " (raise data.zip.maxEntries if this is intentional)");
                }
                // Locale.ROOT: default-locale lower-casing mangles "I" under e.g. tr_TR
                String entryName = entry.getName().toLowerCase(Locale.ROOT);

                // Skip directories, macOS resource-fork junk and unsupported files.
                // Zips made with Finder/`zip` on a Mac carry "__MACOSX/._login.csv"
                // shadow entries that end in a supported extension but are binary
                // metadata, not data - parsing them throws or yields garbage rows.
                if (entry.isDirectory()
                    || isMacOsMetadata(entryName)
                    || (!entryName.endsWith(".xlsx")
                    && !entryName.endsWith(".xls")
                    && !entryName.endsWith(".csv")
                    && !entryName.endsWith(".json"))) {
                    zis.closeEntry();
                    continue;
                }

                logger.info("[ZipDataFileReader] Reading from ZIP entry: " + entry.getName());

                // Extract entry to a temp file
                File tempFile = extractToTemp(zis, entry.getName(), maxTotalBytes - totalBytes);
                totalBytes += tempFile.length();
                try {
                    List<DataRow> rows = registry.readAll(tempFile);

                    for (DataRow row : rows) {
                        runningIndex++;
                        allRows.add(new DataRow(row.toMap(), runningIndex));
                    }
                } finally {
                    // Delete right away (also when parsing throws) instead of only
                    // deleteOnExit(), which leaked the temp file on failure and keeps
                    // every path pinned in memory for the life of the JVM.
                    if (!tempFile.delete()) {
                        tempFile.deleteOnExit();
                    }
                }
                zis.closeEntry();
            }

        } catch (IOException e) {
            throw new DataFileException("[ZipDataFileReader] Failed to read ZIP: " + zipFile.getPath(), e);
        }

        logger.info("[ZipDataFileReader] Total rows read from ZIP: " + allRows.size());
        return allRows;
    }

    private static boolean isMacOsMetadata(String lowerCaseEntryName) {
        String normalized = lowerCaseEntryName.replace('\\', '/');
        if (normalized.startsWith("__macosx/") || normalized.contains("/__macosx/")) {
            return true;
        }
        String base = normalized.substring(normalized.lastIndexOf('/') + 1);
        return base.startsWith("._");
    }

    /** A data file bigger than this inside a ZIP is refused (guards against zip bombs). */
    private static final long MAX_ENTRY_BYTES = 50L * 1024 * 1024;

    /**
     * @param remainingBudget bytes still allowed across the whole ZIP; the extraction stops (and the
     *                        temp file is deleted) as soon as this entry would exceed it
     */
    private static File extractToTemp(ZipInputStream zis, String entryName, long remainingBudget)
            throws IOException {
        String ext = entryName.substring(entryName.lastIndexOf('.'));
        File tempFile = File.createTempFile("ddt_", ext);
        boolean complete = false;
        try (FileOutputStream fos = new FileOutputStream(tempFile)) {
            byte[] buffer = new byte[4096];
            long total = 0;
            int len;
            while ((len = zis.read(buffer)) > 0) {
                total += len;
                if (total > MAX_ENTRY_BYTES) {
                    throw new IOException("ZIP entry '" + entryName + "' is larger than "
                        + (MAX_ENTRY_BYTES / (1024 * 1024)) + " MB - refusing to extract it");
                }
                if (total > remainingBudget) {
                    throw new IOException("ZIP entries add up to more than the allowed total size - refusing to"
                        + " extract '" + entryName + "' (raise data.zip.maxTotalMb if this is intentional)");
                }
                fos.write(buffer, 0, len);
            }
            complete = true;
        } finally {
            if (!complete) {
                tempFile.delete();
            }
        }
        return tempFile;
    }
}
