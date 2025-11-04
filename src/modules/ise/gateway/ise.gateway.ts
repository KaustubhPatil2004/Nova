import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, WebSocket } from 'ws';
import { IseService } from '../services/ise.service';
import { ScreenshotService, ScreenshotConfig } from '../services/screenshot.service';
import { FileUploadService } from '../services/file-upload.service';

@WebSocketGateway({ 
  cors: { origin: '*' },
  transports: ['websocket'],
})
export class IseGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private clientSessions = new Map<WebSocket, {
    frameRate: number;
    quality: number;
    connectionQuality: 'good' | 'medium' | 'poor';
    consecutiveSlowFrames: number;
    interval: NodeJS.Timeout | null;
    lastFrameTime: number;
  }>();

  constructor(
    private readonly iseService: IseService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
  ) {}

  handleConnection(client: WebSocket) {
    console.log('Client connected');
    
    // Initialize client session
    const clientSession = {
      frameRate: 15,
      quality: 80,
      connectionQuality: 'good' as const,
      consecutiveSlowFrames: 0,
      interval: null,
      lastFrameTime: 0,
    };

    this.clientSessions.set(client, clientSession);

    // Start screenshot streaming
    this.startScreenshotStream(client, clientSession);

    // Setup file chooser handler
    const page = this.iseService.getCurrentPage();
    if (page) {
      this.fileUploadService.setupFileChooserHandler(page, () => {
        this.sendMessage(client, {
          type: 'fileUploadRequest',
          message: 'Please select a file to upload',
        });
      });
    }
  }

  handleDisconnect(client: WebSocket) {
    console.log('Client disconnected');
    
    const session = this.clientSessions.get(client);
    if (session?.interval) {
      clearInterval(session.interval);
    }
    
    this.clientSessions.delete(client);
  }

  @SubscribeMessage('browserEvent')
  async handleBrowserEvent(
    @MessageBody() data: any,
    @ConnectedSocket() client: WebSocket,
  ) {
    try {
      if (data.type === 'takeScreenshot') {
        const page = this.iseService.getCurrentPage();
        if (page) {
          const filename = await this.screenshotService.saveScreenshot(page);
          this.sendMessage(client, {
            type: 'screenshotSaved',
            message: `Screenshot saved as ${filename}`,
          });
        }
        return;
      }

      if (data.type === 'fileUpload') {
        const page = this.iseService.getCurrentPage();
        if (page) {
          let result;
          if (data.fileName && data.fileData) {
            result = await this.fileUploadService.handleFileUploadWithData(page, {
              fileName: data.fileName,
              fileData: data.fileData,
              selector: data.selector,
            });
          } else if (data.filePath) {
            result = await this.fileUploadService.handleFileUploadWithPath(page, {
              filePath: data.filePath,
              selector: data.selector,
            });
          }

          if (result) {
            this.sendMessage(client, {
              type: result.success ? 'fileUploadSuccess' : 'fileUploadError',
              message: result.message,
            });
          }
        }
        return;
      }

      // Handle other browser events
      await this.iseService.handleBrowserEvent(data);
    } catch (error) {
      console.error('Error handling browser event:', error);
    }
  }

  private startScreenshotStream(client: WebSocket, session: any) {
    const sendFrame = async () => {
      const page = this.iseService.getCurrentPage();
      if (!page) return;

      const now = Date.now();
      const adaptiveInterval = 1000 / session.frameRate;
      
      if (now - session.lastFrameTime < adaptiveInterval) return;

      const config: ScreenshotConfig = {
        quality: session.quality,
        frameRate: session.frameRate,
        connectionQuality: session.connectionQuality,
      };

      const startTime = Date.now();
      const buffer = await this.screenshotService.captureScreenshot(page, config);
      
      if (buffer && client.readyState === WebSocket.OPEN) {
        client.send(buffer);
        
        const captureTime = Date.now() - startTime;
        const optimized = this.screenshotService.calculateOptimalSettings(captureTime, config);
        
        // Update session with optimized settings
        session.quality = optimized.quality;
        session.frameRate = optimized.frameRate;
        session.connectionQuality = optimized.connectionQuality;
        session.consecutiveSlowFrames = optimized.consecutiveSlowFrames;
        session.lastFrameTime = now;
      }
    };

    // Use requestAnimationFrame-like interval for smoother updates
    session.interval = setInterval(sendFrame, 16); // ~60 FPS check, but actual sending is adaptive
  }

  private sendMessage(client: WebSocket, message: any) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  }
}