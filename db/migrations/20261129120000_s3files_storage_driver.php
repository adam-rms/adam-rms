<?php

declare(strict_types=1);

use Phinx\Migration\AbstractMigration;

final class S3FilesStorageDriver extends AbstractMigration
{
    /**
     * Records which storage driver (S3 or Local) holds each file, so that files uploaded before the
     * driver is changed can still be found. Every existing file is in S3, the only driver until now.
     */
    public function change(): void
    {
        $this->table('s3files')
            ->addColumn('s3files_storage', 'string', [
                'limit' => 10,
                'null' => false,
                'default' => 'S3',
                'after' => 's3files_path',
                'comment' => 'The storage driver that holds the file: S3 or Local',
            ])
            ->update();
    }
}
