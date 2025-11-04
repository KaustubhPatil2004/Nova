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
    sessionId: string; // ✅ Each client has unique session
    userId: string;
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

  async handleConnection(client: WebSocket) {
    console.log('Client connected');
    
    // Generate unique user ID for this connection
    const userId = this.generateUserId();
    
    // Create new browser session for this user
    const sessionId = await this.iseService.createUserSession(userId);
    
    // Initialize client session with unique session ID
    const clientSession = {
      sessionId, // ✅ Each client has unique session
      userId,
      frameRate: 15,
      quality: 80,
      connectionQuality: 'good' as const,
      consecutiveSlowFrames: 0,
      interval: null,
      lastFrameTime: 0,
    };

    this.clientSessions.set(client, clientSession);

    // Start screenshot streaming for this specific session
    this.startScreenshotStream(client, clientSession);

    // Setup file chooser handler for this user's page
    const page = this.iseService.getPageBySessionId(sessionId);
    if (page) {
      this.fileUploadService.setupFileChooserHandler(page, () => {
        this.sendMessage(client, {
          type: 'fileUploadRequest',
          message: 'Please select a file to upload',
        });
      });
    }
  }

  async handleDisconnect(client: WebSocket) {
    console.log('Client disconnected');
    
    const session = this.clientSessions.get(client);
    if (session) {
      if (session.interval) {
        clearInterval(session.interval);
      }
      // ✅ Close user's specific session
      await this.iseService.closeUserSession(session.sessionId);
    }
    
    this.clientSessions.delete(client);
  }

  private generateUserId(): string {
    return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  @SubscribeMessage('browserEvent')
  async handleBrowserEvent(
    @MessageBody() data: any,
    @ConnectedSocket() client: WebSocket,
  ) {
    const session = this.clientSessions.get(client);
    if (!session) {
      console.warn('No session found for client');
      return;
    }

    try {
      if (data.type === 'takeScreenshot') {
        const page = this.iseService.getPageBySessionId(session.sessionId);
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
        const page = this.iseService.getPageBySessionId(session.sessionId);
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

      // Handle other browser events for this specific session
      await this.iseService.handleBrowserEvent(session.sessionId, data);
    } catch (error) {
      console.error('Error handling browser event:', error);
      this.sendMessage(client, {
        type: 'error',
        message: 'Failed to handle browser event',
      });
    }
  }

  private startScreenshotStream(client: WebSocket, session: any) {
    const sendFrame = async () => {
      // ✅ Get page specific to this user's session
      const page = this.iseService.getPageBySessionId(session.sessionId);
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
        client.send(buffer); // ✅ Each user gets their own screenshots
        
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