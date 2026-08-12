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
import { InterpreterService } from 'src/common/test-executor/service/interpreter.service';
import { BaseExecutor } from 'src/common/test-executor/base/base-executor';
import { testCaseInterface } from 'src/common/test-executor/interfaces/test-case.interface';
import { ApiService } from 'src/modules/api/services/api.service';
import { TestActionsService } from 'src/modules/test-actions/services/test-actions.service';
import { LocatorService } from 'src/modules/locators/services/locator.service';
import { FileStorageService } from 'src/modules/file-storage/service/file-storage.service';
import { GlobalPropertiesService } from 'src/modules/resources/service/global-properties.service';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { TestCaseService } from 'src/modules/test-case/service/test-case.service';
import { PreviousStatementResult } from 'src/common/test-executor/interfaces/executor.interface';

@WebSocketGateway({
  cors: {
    origin: process.env.NODE_ENV === 'production'
      ? [process.env.FRONTEND_URL || 'https://nova.healthrx.co.in']
      : ['http://localhost:3000', 'http://localhost:8080', 'http://localhost:5173'],
    credentials: true
  },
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
    baseExecutor?: BaseExecutor;
    localVariables?: { [key: string]: string };
    previousStatementResult?: PreviousStatementResult;
    jwtPayload: JwtPayload;
  }>();

  constructor(
    private readonly iseService: IseService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
    private readonly interpreterService: InterpreterService,
    private readonly locatorService: LocatorService,
    private readonly testActionService: TestActionsService,
    private readonly testApiService: ApiService,
    private readonly fileStorageService: FileStorageService,
    private readonly globalPropertiesService: GlobalPropertiesService,
    private readonly testCaseService: TestCaseService,
  ) {
    // ✅ Hook into locator modifications and broadcast to the active client pool
    this.locatorService.registerLocatorsChangedListener(async (context, jwtPayload) => {
      await this.broadcastUpdatedLocators(context, jwtPayload);
    });
  }

  async handleConnection(client: WebSocket, ...args: any[]) {
    // console.log('Client connected:', args[0].url);

    // Extract session config from connection query params or headers
    const sessionConfig = this.extractSessionConfig(args);
    let jwtPayload: JwtPayload;
    try {
      const token = sessionConfig.token;
      const payloadPart = token && token.split('.')[1];
      if (!payloadPart) {
        throw new Error('Invalid JWT token');
      }
      jwtPayload = JSON.parse(Buffer.from(payloadPart, 'base64').toString()) as JwtPayload;
    } catch (error: any) {
      console.error('Error parsing JWT token from session config:', error);
      this.sendMessage(client, {
        type: 'error',
        message: 'Invalid authentication token. Connection will be closed.',
      });
      client.close();
      return;
    }
    console.log('Session config for new connection:', sessionConfig);
    // Generate unique user ID for this connection
    const userId = this.generateUserId();

    // Create new browser session with config
    try {
      const sessionId = await this.iseService.createUserSession(userId, sessionConfig);
      if (!sessionId) return;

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
        jwtPayload: jwtPayload,
      };

      this.clientSessions.set(client, clientSession);

      this.iseService.registerPageEventCallback(sessionId, (sessId, eventType, pageInfo) => {
        this.handlePageEvent(client, sessId, eventType, pageInfo);
      });

      const pagesInfo = this.iseService.getSessionPages(sessionId);


      // Send session info to client
      this.sendMessage(client, {
        type: 'sessionCreated',
        sessionId: sessionId,
        userId: userId,
        config: sessionConfig,
        pages: pagesInfo?.pageIds || [],
        activePageId: pagesInfo?.activePageId || null,
      });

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
    } catch (error: any) {
      console.error('Error creating user session:', error);
      this.sendMessage(client, {
        type: 'error',
        message: 'Failed to create browser session. Please try again later.',
      });
      client.close();
      return;
    };
  }

  private handlePageEvent(client: WebSocket, sessionId: string, eventType: 'pageOpened' | 'pageClosed', pageInfo: { pageId: string; url: string; pages: string[] }) {
    console.log(`📄 Page event: ${eventType} for session ${sessionId}`);

    this.sendMessage(client, {
      type: eventType,
      sessionId: sessionId,
      pageId: pageInfo.pageId,
      url: pageInfo.url,
      pages: pageInfo.pages,
    });
  }

  async handleDisconnect(client: WebSocket) {
    console.log('Client disconnected');

    const session = this.clientSessions.get(client);
    if (session) {
      if (session.interval) {
        clearInterval(session.interval);
      }
      // ✅ Close user's specific session
      this.iseService.unregisterPageEventCallback(session.sessionId);
      await this.iseService.closeUserSession(session.sessionId);
    }

    this.clientSessions.delete(client);
  }

  private generateUserId(): string {
    return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private extractSessionConfig(args: any[]): any {
    try {
      const url = new URL(args[0].url, 'ws://localhost:3000');
      const searchParams = url.searchParams;

      console.log('Extracted query parameters:');
      const config: any = {};
      for (const [key, value] of searchParams.entries()) {
        console.log(`  ${key}: ${value}`);
        config[key] = value;
      }
      return {
        url: config.url || 'https://google.com',
        width: parseInt(config.width) || 1280,
        height: parseInt(config.height) || 800,
        context: config.context || "",
        actionId: config.actionId || "",
        token: config.token || ""
      };
    } catch (error: any) {
      console.warn('Failed to extract session config, using defaults');
      return {
        url: 'https://google.com',
        width: 1280,
        height: 800
      };
    }
  }

  @SubscribeMessage('browserEvent')
  async handleBrowserEvent(
    @MessageBody() data: any,
    @ConnectedSocket() client: WebSocket,
  ) {
    console.log('Handling browser event:', data);
    const session = this.clientSessions.get(client);
    const jwtPayload = session?.jwtPayload;
    if (!session || !jwtPayload) {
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
      else if (data.type === "executeTestCase") {
        let executor: BaseExecutor;
        console.log("Executing test case via ISE Gateway:", data.testCaseId);
        const testCase = await this.testCaseService.getTestCaseById(data.testCaseId, jwtPayload);
        if (!testCase) {
          this.sendMessage(client, {
            type: 'error',
            message: `Test case with id ${data.testCaseId} not found`,
          });
          return;
        }
        const testData: testCaseInterface = {
          testId: data.testCaseId,
          testName: testCase.testName || "Unnamed Test Case",
          executionId: `exec-${data.testCaseId}-${Date.now()}`,
          actions: testCase.actions || [],
        }
        executor = new BaseExecutor(
          testData,
          this.locatorService,
          this.testActionService,
          this.interpreterService,
          this.testApiService,
          this.fileStorageService,
          this.globalPropertiesService
        );
        session.baseExecutor = executor;
        session.localVariables = {};

        const page = this.iseService.getPageBySessionId(session.sessionId);
        if (!page) {
          this.sendMessage(client, {
            type: 'error',
            message: 'No page found for the current session',
          });
          return;
        }
        try {
          const result = await executor.executeTestCase(jwtPayload, page, client);
          console.log(`Running step: ${JSON.stringify(result)}`);
          this.applyViewportChange(session.sessionId, result.viewportChanged);

          const pagesInfo = this.iseService.getSessionPages(session.sessionId);
          this.sendMessage(client, {
            type: 'testCaseExecuted',
            message: `Test case (${data.testCaseId || "Unnamed Test Case"}) executed successfully`,
            success: result.status === 'SUCCESS',
            error: result.errorDetails || null,
            pages: pagesInfo?.pageIds || [],
            activePageId: pagesInfo?.activePageId || null
          });
        } catch (error: any) {
          this.sendMessage(client, {
            type: 'error',
            message: `Failed to execute test case: ${error.message}`,
          });
          return;
        }
        return;
      }

      if (data.type === 'runStep' || data.type === 'runAction') {
        let executor: BaseExecutor
        if (session.baseExecutor) {
          executor = session.baseExecutor;
        } else {
          executor = new BaseExecutor(
            {} as testCaseInterface,
            this.locatorService,
            this.testActionService,
            this.interpreterService,
            this.testApiService,
            this.fileStorageService,
            this.globalPropertiesService
          );
          session.baseExecutor = executor;
          session.localVariables = {};
          session.previousStatementResult = undefined;
        }
        let steps;
        if (data.type === 'runStep') {
          steps = [data.step];
        } else {
          steps = await this.testActionService.getActionStepById(data.actionId);
        }
        const actionId = data.actionId;
        const page = this.iseService.getPageBySessionId(session.sessionId);
        if (!page) {
          this.sendMessage(client, {
            type: 'error',
            message: 'No page found for the current session',
          });
          return;
        }
        // ✅ Thread the previous sibling statement's result through so ELSE/ELSE_IF steps
        // correctly see whether the preceding IF/ELSE_IF actually failed.
        // - runAction executes the whole action's steps in this one loop, so start fresh.
        // - runStep executes one step per call, so continue from what ran last in this session.
        let previousStatementResult: PreviousStatementResult = data.type === 'runAction'
          ? ({} as PreviousStatementResult)
          : (session.previousStatementResult || ({} as PreviousStatementResult));
        // If a single ELSE/ELSE_IF step is run in true isolation (no relevant step ran
        // before it in this session), treat it as if the preceding IF failed so the user's
        // explicit "run this step" request still executes its body.
        if (data.type === 'runStep' && !previousStatementResult.statementType &&
          (data.step?.statementType === 'ELSE' || data.step?.statementType === 'ELSE_IF')) {
          previousStatementResult = { stepType: 'STATEMENT', statementType: 'IF', conditionResult: false };
        }
        for (const step of steps) {
          try {
            const result = await executor.runSingleStep(page, step, data.context, actionId, data.testCaseParameters || [], client, session.localVariables || {}, jwtPayload, previousStatementResult);
            previousStatementResult = result.previousStatementResult;
            this.applyViewportChange(session.sessionId, result.viewportChanged);
            if (data.type === 'runStep') {
              session.previousStatementResult = previousStatementResult;
            }
            console.log(`Running step: ${JSON.stringify(step)}`);
            // ✅ If page was updated (new page opened or switched), update ISE service
            if (result.updatedPage && result.updatedPage !== page) {
              console.log(`📄 Page changed from ${page.url()} to ${result.updatedPage.url()}`);

              // Update the ISE service to track the new active page
              // You'll need to add this method to iseService
              this.iseService.updateActivePageForSession(session.sessionId, result.updatedPage);
            }
            const pagesInfo = this.iseService.getSessionPages(session.sessionId);
            this.sendMessage(client, {
              type: data.type === 'runStep' ? 'stepExecuted' : 'actionStepExecuted',
              message: `Step (${step.stepOrder}) executed successfully`,
              stepOrder: step.stepOrder,
              success: result.success,
              error: result.error || null,
              pages: pagesInfo?.pageIds || [],
              activePageId: pagesInfo?.activePageId || null,
              currentPageName: result.currentPageName,
              allPageNames: result.allPages,
            });
          } catch (error: any) {
            const pagesInfo = this.iseService.getSessionPages(session.sessionId);

            this.sendMessage(client, {
              type: data.type === 'runStep' ? 'stepExecuted' : 'actionStepExecuted',
              message: `Step (${step.stepOrder}) execution failed: ${error.message}`,
              stepOrder: step.stepOrder,
              success: false,
              error: error.message || 'Execution error encountered',
              pages: pagesInfo?.pageIds || [],
              activePageId: pagesInfo?.activePageId || null,
            });

            if (data.type === 'runAction') {
              // 👉 ADD THIS LOG TO PROVE THE BACKEND IS FIRING THE KILL SIGNAL
              console.log(`[WEBSOCKET] Sending actionExecuted failure to frontend for action: ${actionId}`);

              this.sendMessage(client, {
                type: 'actionExecuted',
                message: `Action (${actionId}) failed: ${error.message}`,
                actionId: actionId,
                success: false,
                error: error.message
              });
            }

            return; // Halt backend execution
          }
        }
        if (data.type === 'runAction') {
          this.sendMessage(client, {
            type: 'actionExecuted',
            message: `Action (${actionId}) executed successfully`,
            actionId: actionId,
            outputVariables: await session.baseExecutor?.getOutputVariables() || [],
            localVariables: session.localVariables || {},
            success: true
          });
        }
        return;
      }
      if (data.type === 'switchPage') {
        const success = this.iseService.switchToPage(session.sessionId, data.pageId);
        const pagesInfo = this.iseService.getSessionPages(session.sessionId);

        this.sendMessage(client, {
          type: 'pageSwitched',
          success: success,
          pageId: data.pageId,
          pages: pagesInfo?.pageIds || [],
          activePageId: pagesInfo?.activePageId || null,
        });
        return;
      }

      // Handle other browser events for this specific session
      const responseMessage = await this.iseService.handleBrowserEvent(session.sessionId, data, jwtPayload);
      if (responseMessage) {
        if (!responseMessage.pages) {
          const pagesInfo = this.iseService.getSessionPages(session.sessionId);
          responseMessage.pages = pagesInfo?.pageIds || [];
          responseMessage.activePageId = pagesInfo?.activePageId || null;
        }
        this.sendMessage(client, responseMessage);
      }
    } catch (error: any) {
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

      // Skip this frame if page is closed - the service will provide a new active page next time
      if (page.isClosed()) {
        // Check if this is the main page (session should end) or just a secondary page
        const iseSession = this.iseService.getSession(session.sessionId);
        if (!iseSession || iseSession.pages.length === 0) {
          console.warn(`🔒 All pages closed for session ${session.sessionId}`);
          this.handlePageClosed(client, session);
          return;
        }
        // Secondary page closed, skip this frame and wait for active page switch
        return;
      }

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

      if (buffer && client.readyState === WebSocket.OPEN && !page.isClosed()) {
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

  // Keep the ISE session's own width/height in sync after a VP_001/VP_002 step,
  // the same fields the canvasResize handler mutates directly in ise.service.ts.
  private applyViewportChange(sessionId: string, viewportChanged?: { width: number; height: number }) {
    if (!viewportChanged) return;
    const iseSession = this.iseService.getSession(sessionId);
    if (iseSession) {
      iseSession.width = viewportChanged.width;
      iseSession.height = viewportChanged.height;
    }
  }

  private async handlePageClosed(client: WebSocket, session: any) {
    console.log(`🔒 Handling page closure for session ${session.sessionId}`);

    // Stop screenshot streaming
    if (session.interval) {
      clearInterval(session.interval);
      session.interval = null;
    }

    // Send closure notification to frontend
    this.sendMessage(client, {
      type: 'sessionClosed',
      sessionId: session.sessionId,
      reason: 'Browser page was closed',
      message: 'The browser session has ended. Please reconnect to start a new session.',
      timestamp: new Date().toISOString()
    });

    // Clean up session
    this.cleanupClientSession(client, session);
  }

  private cleanupClientSession(client: WebSocket, session: any) {
    try {
      // Stop any remaining intervals
      if (session.interval) {
        clearInterval(session.interval);
      }
      this.iseService.unregisterPageEventCallback(session.sessionId);
      this.iseService.closeUserSession(session.sessionId);
      this.clientSessions.delete(client);
      console.log(`🧹 Cleaned up session ${session.sessionId}`);
    } catch (error: any) {
      console.error(`❌ Error during cleanup for session ${session.sessionId}:`, error);
    }
  }

  private async broadcastUpdatedLocators(context: string, jwtPayload: JwtPayload) {
    try {
      // 1. Fetch fresh locator list from DB matching context and permission filters
      const updatedDocument = await this.locatorService.findLocatorsByContext(context, jwtPayload);
      const locatorList = updatedDocument?.locators || [];

      console.log(`[WEBSOCKET LIVE-SYNC] Broadcasting ${locatorList.length} updated locators for context: "${context}"`);

      // 2. Locate all clients tied to this team session and update their side panels
      for (const [client, session] of this.clientSessions.entries()) {
        if (client.readyState === WebSocket.OPEN) {
          this.sendMessage(client, {
            type: 'locatorsRefreshed',
            context: context,
            locators: locatorList, // Sends the fully updated locator matrix array
            timestamp: new Date().toISOString()
          });
        }
      }
    } catch (error: any) {
      console.error('❌ Failed to broadcast synchronized locators payload:', error.message);
    }
  }
}