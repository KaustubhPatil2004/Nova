import { 
  Controller, 
  Post, 
  Get, 
  Delete, 
  Param, 
  Query,
  UseInterceptors, 
  UploadedFile, 
  Res, 
  HttpCode,
  BadRequestException,
  Body,
  Req
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiParam, ApiQuery } from '@nestjs/swagger';

import { Public } from '../../../auth/public.decorator'; // Adjust path as needed
import { FileStorageService } from '../service/file-storage.service';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

@ApiTags('File Storage')
@Controller('files')
export class FileStorageController {
  constructor(private readonly fileStorageService: FileStorageService) {}

  
  @Post('upload')
  @UseInterceptors(FileInterceptor('file', {
    limits: {
      fileSize: 8 * 1024 * 1024, // 8MB limit (leave some buffer under GridFS 16MB)
    },
  }))
  @ApiOperation({ summary: 'Upload a file' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'File uploaded successfully' })
  @ApiResponse({ status: 400, description: 'Invalid file or upload failed' })
  async uploadFile(@UploadedFile() file: Express.Multer.File, @Body() body: { name?: string, actionId?:string }) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const actionId = body.actionId?.trim();
    if (!actionId) {
      throw new BadRequestException('actionId is required — save the test action before uploading a file to it');
    }

    const fileName = body.name?.trim() || file.originalname;
    const result = await this.fileStorageService.uploadFile(
      fileName,
      file.buffer,
      file.mimetype,
      {
        uploadedBy: 'system', // You can add user info here
        tags: [], // Add tags if needed
      },
      actionId
    );

    return {
      success: true,
      message: 'File uploaded successfully',
      fileId: result.fileId,
      fileName: result.fileName,
      size: result.size
    };
  }

  
  @Get('download/:fileId')
  @ApiOperation({ summary: 'Download a file by ID' })
  @ApiParam({ name: 'fileId', description: 'MongoDB ObjectId of the file' })
  @ApiResponse({ status: 200, description: 'File downloaded successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async downloadFile(@Param('fileId') fileId: string,@Query("actionId") actionId:string, @Res() res: Response, @Req() req:any) {
    const jwtPayload = req.user as JwtPayload;
    const actionDetails =  await this.fileStorageService.getFilesByActionId(actionId, jwtPayload);
    if(!actionDetails){
        throw new BadRequestException(`Test Action with id "${actionId}" does not exist or you do not have access`);
    }
    if(!actionDetails.find(file => file.id.toString() === fileId)){
        throw new BadRequestException(`File with id "${fileId}" is not associated with Action ID "${actionId}" or you do not have access`);
    }
    const { buffer, metadata } = await this.fileStorageService.downloadFile(fileId);

    res.set({
      'Content-Type': metadata.contentType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${metadata.originalName}"`,
      'Content-Length': buffer.length.toString(),
    });

    res.send(buffer);
  }

  @Get('info/:fileId')
  @ApiOperation({ summary: 'Get file information' })
  @ApiParam({ name: 'fileId', description: 'MongoDB ObjectId of the file' })
  @ApiResponse({ status: 200, description: 'File info retrieved successfully' })
  async getFileInfo(@Param('fileId') fileId: string) {
    const fileInfo = await this.fileStorageService.getFileInfo(fileId);
    return {
      success: true,
      file: {
        id: fileInfo._id,
        filename: fileInfo.filename,
        length: fileInfo.length,
        uploadDate: fileInfo.uploadDate,
        metadata: fileInfo.metadata
      }
    };
  }

  @Get('list')
  @ApiOperation({ summary: 'List all files' })
  @ApiQuery({ name: 'limit', required: false, description: 'Number of files to return (default: 50)' })
  @ApiQuery({ name: 'skip', required: false, description: 'Number of files to skip (default: 0)' })
  @ApiResponse({ status: 200, description: 'Files listed successfully' })
  async listFiles(
    @Query('limit') limit: string = '50',
    @Query('skip') skip: string = '0'
  ) {
    const files = await this.fileStorageService.listFiles(
      parseInt(limit),
      parseInt(skip)
    );

    return {
      success: true,
      files: files.map(file => ({
        id: file._id,
        filename: file.filename,
        length: file.length,
        uploadDate: file.uploadDate,
        metadata: file.metadata
      })),
      total: files.length
    };
  }

  @Get('search')
  @ApiOperation({ summary: 'Search files by name' })
  @ApiQuery({ name: 'q', description: 'Search term' })
  @ApiResponse({ status: 200, description: 'Search completed successfully' })
  async searchFiles(@Query('q') searchTerm: string) {
    if (!searchTerm) {
      throw new BadRequestException('Search term is required');
    }

    const files = await this.fileStorageService.searchFiles(searchTerm);

    return {
      success: true,
      files: files.map(file => ({
        id: file._id,
        filename: file.filename,
        length: file.length,
        uploadDate: file.uploadDate,
        metadata: file.metadata
      })),
      total: files.length
    };
  }

  @Delete(':fileId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a file' })
  @ApiParam({ name: 'fileId', description: 'MongoDB ObjectId of the file' })
  @ApiResponse({ status: 200, description: 'File deleted successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async deleteFile(@Param('fileId') fileId: string, @Query('actionId') actionId:string, @Req() req:any) {
    const jwtPayload = req.user as JwtPayload;
    const deleted = await this.fileStorageService.deleteFile(fileId, actionId, jwtPayload);

    return {
      success: deleted,
      message: deleted ? 'File deleted successfully' : 'Failed to delete file or file not found'
    };
  }

  @Get('/action/:actionId')
  @ApiOperation({ summary: 'Get files by action ID' })
  @ApiParam({ name: 'actionId', description: 'Action ID associated with the files' })
  @ApiResponse({ status: 200, description: 'Files retrieved successfully' })
  async getFilesByActionId(@Param('actionId') actionId: string, @Req() req:any) {
    const jwtPayload = req.user as JwtPayload;
    return await this.fileStorageService.getFilesByActionId(actionId, jwtPayload);
  }
}