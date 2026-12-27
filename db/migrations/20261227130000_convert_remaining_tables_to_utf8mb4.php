<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

/**
 * Tables created without a character set take the database's default, so on a server whose default isn't utf8mb4 (such as
 * one upgraded from MySQL 5.7) they can't hold emoji or many other characters. 20250302170000_fix_collation.php listed the
 * tables it converted and missed some of these, so this looks for any that are left. Where there are none it changes nothing.
 */
final class ConvertRemainingTablesToUtf8mb4 extends AbstractMigration
{
    private const CHARACTER_SET = "CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"; // The collation every other table uses

    public function up(): void
    {
        $database = $this->fetchRow("SELECT DATABASE() AS name, DEFAULT_CHARACTER_SET_NAME AS charset FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = DATABASE()");
        if ($database['charset'] !== 'utf8mb4') $this->execute("ALTER DATABASE `" . str_replace("`", "``", $database['name']) . "` " . self::CHARACTER_SET);

        $tables = $this->fetchAll("SELECT TABLE_NAME AS name FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND (
                TABLE_COLLATION NOT LIKE 'utf8mb4\\_%'
                OR TABLE_NAME IN (SELECT TABLE_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND CHARACTER_SET_NAME <> 'utf8mb4')
            )");
        foreach ($tables as $table) {
            $this->execute("ALTER TABLE `" . str_replace("`", "``", $table['name']) . "` CONVERT TO " . self::CHARACTER_SET);
        }
    }

    public function down(): void
    {
        // Converting back would lose any characters the old character set can't hold
    }
}
