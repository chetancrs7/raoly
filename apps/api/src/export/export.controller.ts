import { Controller, Get, Logger, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { type ExportQuery, zExportQuery } from '@pm/shared';
import { ZipArchive } from 'archiver';
import type { Response } from 'express';

import { CurrentUser } from '../auth';
import { zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodQuery } from '../common/swagger';
import { ExportService } from './export.service';

@ApiTags('export')
@ApiErrorResponses(401)
@Controller('export')
export class ExportController {
  private readonly logger = new Logger(ExportController.name);

  constructor(private readonly service: ExportService) {}

  /**
   * Everything the user owns as one ZIP: a pm-export-YYYY-MM-DD/ folder with
   * manifest.json, README.md and a JSON file per table. Fetched with a plain
   * `<a href download>` (cookie auth), like the audit log's CSV.
   *
   * The queries finish before the first byte, so a failure there is an
   * ordinary JSON error; after that the ZIP streams, and a failure mid-way
   * can only cut the connection (the browser reports a failed download).
   */
  @Get()
  @ApiOperation({
    operationId: 'exportUserData',
    summary: 'Export all of your data as a ZIP of JSON files (manifest + README + one per table)',
  })
  @ApiZodQuery(zExportQuery)
  @ApiProduces('application/zip')
  @ApiErrorResponses(400)
  async export(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zExportQuery)) query: ExportQuery,
    @Res() res: Response,
  ): Promise<void> {
    const { folderName, manifest, readme, files } = await this.service.build(userId, query);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${folderName}.zip"`);
    // Personal data: never kept by a proxy or the browser cache.
    res.setHeader('Cache-Control', 'no-store');

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', (err) => {
      this.logger.error(`Export for ${userId} failed mid-stream: ${err.message}`);
      res.destroy(err);
    });
    archive.pipe(res);

    archive.append(JSON.stringify(manifest, null, 2), { name: `${folderName}/manifest.json` });
    archive.append(readme, { name: `${folderName}/README.md` });
    for (const file of files) {
      archive.append(JSON.stringify(file.data, null, 2), { name: `${folderName}/${file.name}` });
    }
    await archive.finalize();
  }
}
