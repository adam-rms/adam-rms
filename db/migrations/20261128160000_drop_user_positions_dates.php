<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class DropUserPositionsDates extends AbstractMigration
{
    /**
     * Server positions had start and end dates that nothing enforced: a position gives its permissions until it's
     * removed. They're dropped so they don't look like a way to take someone's access away.
     */
    public function up(): void
    {
        $this->table('userPositions')
            ->removeColumn('userPositions_start')
            ->removeColumn('userPositions_end')
            ->update();
    }

    public function down(): void
    {
        $this->table('userPositions')
            ->addColumn('userPositions_start', 'timestamp', ['null' => false, 'default' => 'CURRENT_TIMESTAMP', 'after' => 'users_userid'])
            ->addColumn('userPositions_end', 'timestamp', ['null' => true, 'default' => null, 'after' => 'userPositions_start'])
            ->update();
    }
}
