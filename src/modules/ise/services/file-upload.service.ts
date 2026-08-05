import { Injectable } from '@nestjs/common';
import { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface FileUploadData {
  fileName: string;
  fileData: string; // base64 encoded
  selector?: string;
}

export interface FileUploadPath {
  filePath: string;
  selector?: string;
}

@Injectable()
export class FileUploadService {
  private tempDir = './temp';

  constructor() {
    // Ensure temp directory exists
    try {
      if (!fs.existsSync(this.tempDir)) {
        fs.mkdirSync(this.tempDir, { recursive: true });
      }
    } catch (error : any) {
      this.tempDir = os.tmpdir();
      console.warn(`Failed to create temp directory using ${this.tempDir}, OS temp directory instead.`);
    }
  }

  async handleFileUploadWithData(
    page: Page,
    uploadData: FileUploadData,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const { fileName, fileData, selector = 'input[type="file"]' } = uploadData;

      // Generate unique filename to avoid conflicts
      const timestamp = Date.now();
      const uniqueFileName = `${timestamp}_${fileName}`;
      const tempFilePath = path.join(this.tempDir, uniqueFileName);

      // Convert base64 data to buffer and save file
      const fileBuffer = Buffer.from(fileData, 'base64');
      fs.writeFileSync(tempFilePath, fileBuffer);

      // Upload the file using the saved path
      await page.setInputFiles(selector, tempFilePath);

      // Optionally delete the temporary file after upload
      // fs.unlinkSync(tempFilePath);

      return {
        success: true,
        message: 'File uploaded successfully',
      };
    } catch (error : any) {
      return {
        success: false,
        message: `Failed to upload file: ${error.message}`,
      };
    }
  }

  async handleFileUploadWithPath(
    page: Page,
    uploadPath: FileUploadPath,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const { filePath, selector = 'input[type="file"]' } = uploadPath;

      // Upload the file using the provided path
      await page.setInputFiles(selector, filePath);

      return {
        success: true,
        message: 'File uploaded successfully',
      };
    } catch (error : any) {
      return {
        success: false,
        message: `Failed to upload file: ${error.message}`,
      };
    }
  }

  async setupFileChooserHandler(
    page: Page,
    onFileChooserRequest: () => void,
  ): Promise<void> {
    page.on('filechooser', async (fileChooser) => {
      // Notify client that file chooser is opened
      onFileChooserRequest();

      // Cancel the current file chooser
      await fileChooser.setFiles([]);
    });
  }

  cleanupTempFiles(olderThanHours = 24): void {
    try {
      const files = fs.readdirSync(this.tempDir);
      const cutoffTime = Date.now() - (olderThanHours * 60 * 60 * 1000);

      files.forEach(file => {
        const filePath = path.join(this.tempDir, file);
        const stats = fs.statSync(filePath);

        if (stats.mtime.getTime() < cutoffTime) {
          fs.unlinkSync(filePath);
          console.log(`Cleaned up old temp file: ${file}`);
        }
      });
    } catch (error : any) {
      console.error('Error cleaning up temp files:', error);
    }
  }
}