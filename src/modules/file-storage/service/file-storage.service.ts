import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import { GridFSBucket, ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { FileStorageDocument, FileStorageModel, FileStorageSchema } from '../schema/file-storage.schema';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { TestActionsService } from 'src/modules/test-actions/services/test-actions.service';

@Injectable()
export class FileStorageService {
  
  private gridFSBucket: GridFSBucket | null = null;

  constructor(
    @InjectConnection() private connection: Connection,
    @InjectModel(FileStorageSchema.name) private fileStorageModel: Model<FileStorageDocument>,
    private readonly testActionService: TestActionsService
) {}

  private getGridFSBucket(): GridFSBucket {
    if (!this.gridFSBucket) {
      if (!this.connection.db) {
        throw new Error('MongoDB connection not established');
      }
      this.gridFSBucket = new GridFSBucket(this.connection.db, {
        bucketName: 'testFiles'
      });
    }
    return this.gridFSBucket;
  }

  async uploadFile(
    fileName: string,
    buffer: Buffer,
    contentType: string | undefined,
    metadata: any,
    actionId: string
  ): Promise<{ fileId: ObjectId; fileName: string; size: number }> {
    try {
      const bucket = this.getGridFSBucket(); // Use the getter method
      
      // Check file size (GridFS max is 16MB)
      if (buffer.length > 16 * 1024 * 1024) {
        throw new BadRequestException('File size exceeds 16MB limit');
      }

      return new Promise((resolve, reject) => {
        const readable = new Readable();
        readable.push(buffer);
        readable.push(null);

        const uploadStream = bucket.openUploadStream(fileName, {
          metadata: {
            originalName: fileName,
            contentType: contentType || 'application/octet-stream',
            uploadDate: new Date(),
            size: buffer.length,
            ...metadata
          }
        });

        readable.pipe(uploadStream);

        uploadStream.on('finish', () => {
            const newFile = new this.fileStorageModel({
                fileName: fileName,
                fileId: uploadStream.id,
                uploadDate: new Date(),
                size: buffer.length,
                actionId: actionId
            });
            newFile.save()
                .then(() => {
                    resolve({
                        fileId: uploadStream.id,
                        fileName: fileName,
                        size: buffer.length
                    });
                })
                .catch((error: any) => {
                    // Metadata record failed to persist — roll back the orphaned GridFS blob so
                    // it can't linger as an unfindable file, then surface the real failure.
                    bucket.delete(uploadStream.id).catch(() => {});
                    reject(new BadRequestException(`Failed to save file metadata: ${error.message}`));
                });
        });

        uploadStream.on('error', (error) => {
          reject(new BadRequestException(`Upload failed: ${error.message}`));
        });
      });
    } catch (error : any) {
      throw new BadRequestException(`File upload failed: ${error.message}`);
    }
  }

  async downloadFile(fileId: string | ObjectId): Promise<{ buffer: Buffer; metadata: any }> {
    try {
      const bucket = this.getGridFSBucket();
      const objectId = typeof fileId === 'string' ? new ObjectId(fileId) : fileId;

      // Check if file exists
      const fileInfo = await bucket.find({ _id: objectId }).toArray();
      if (!fileInfo.length) {
        throw new NotFoundException('File not found');
      }

      return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        const downloadStream = bucket.openDownloadStream(objectId);

        downloadStream.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });

        downloadStream.on('end', () => {
          resolve({
            buffer: Buffer.concat(chunks),
            metadata: fileInfo[0].metadata
          });
        });

        downloadStream.on('error', (error) => {
          reject(new NotFoundException(`Download failed: ${error.message}`));
        });
      });
    } catch (error : any) {
      if (error instanceof NotFoundException) throw error;
      throw new BadRequestException(`Download failed: ${error.message}`);
    }
  }

  async deleteFile(fileId: string | ObjectId, actionId:string, jwtPayload: JwtPayload): Promise<boolean> {
    const actionDetails =  await this.testActionService.getTestActionById(actionId, jwtPayload);
    if(!actionDetails){
        throw new NotFoundException(`Test Action with id "${actionId}" does not exist`);
    }
    const fileData = await this.fileStorageModel.findOne({ _id: fileId, actionId: actionId }).exec();
    if (!fileData) {
        throw new NotFoundException('File not found or actionId mismatch');
    }
    
    try {
      const bucket = this.getGridFSBucket();
      const objectId = typeof fileData.fileId === 'string' ? new ObjectId(fileData.fileId) : fileData.fileId;
      await bucket.delete(objectId);
      await fileData.deleteOne();
      return true;
    } catch (error : any) {
      return false;
    }
  }

  async listFiles(limit = 50, skip = 0): Promise<any[]> {
    try {
      const bucket = this.getGridFSBucket();
      return await bucket
        .find({})
        .limit(limit)
        .skip(skip)
        .sort({ uploadDate: -1 })
        .toArray();
    } catch (error : any) {
      throw new BadRequestException(`Failed to list files: ${error.message}`);
    }
  }

  async getFileInfo(fileId: string | ObjectId): Promise<any> {
    try {
      const bucket = this.getGridFSBucket();
      const objectId = typeof fileId === 'string' ? new ObjectId(fileId) : fileId;
      const fileInfo = await bucket.find({ _id: objectId }).toArray();
      
      if (!fileInfo.length) {
        throw new NotFoundException('File not found');
      }

      return fileInfo[0];
    } catch (error : any) {
      if (error instanceof NotFoundException) throw error;
      throw new BadRequestException(`Failed to get file info: ${error.message}`);
    }
  }

  async searchFiles(searchTerm: string): Promise<any[]> {
    try {
      const bucket = this.getGridFSBucket();
      return await bucket
        .find({
          $or: [
            { filename: { $regex: searchTerm, $options: 'i' } },
            { 'metadata.originalName': { $regex: searchTerm, $options: 'i' } }
          ]
        })
        .toArray();
    } catch (error : any) {
      throw new BadRequestException(`Search failed: ${error.message}`);
    }
  }

  async searchFilesById(fileIds: string[]): Promise<any[]> {
    try {
      const bucket = this.getGridFSBucket();
      return await bucket
        .find({
          $or: [
            { _id: { $in: fileIds.map(id => new ObjectId(id)) } }
          ]
        })
        .toArray();
    } catch (error : any) {
      throw new BadRequestException(`Search failed: ${error.message}`);
    }
  }

  async getFileIdByFileName(fileName: string): Promise<string | null> {
    const fileRecord = await this.fileStorageModel.findOne({ fileName: fileName });
    return fileRecord ? fileRecord.fileId : null;
  }

  async getFilesByActionId(actionId: string, jwtPayload: JwtPayload):Promise<any[]> {
    const actionDetails =  await this.testActionService.getTestActionById(actionId, jwtPayload);
    if(!actionDetails){
        throw new NotFoundException(`Test Action with id "${actionId}" does not exist`);
    }
    const fileData = await this.fileStorageModel.find({ actionId: actionId }).exec();
    const fileIds = fileData.map(file => file.fileId.toString());
    const filesInGridFS = await this.searchFilesById(fileIds);
    return filesInGridFS.map(file => ({
        fileDataId: fileData.find(fd => fd.fileId.toString() === file._id.toString())?._id || null,
        id: file._id,
        filename: file.filename,
        uploadDate: file.uploadDate,
        metadata: file.metadata
    }));
  }
}