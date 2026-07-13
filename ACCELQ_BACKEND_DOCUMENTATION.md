# NOVA Backend Project Documentation

## 📋 **Project Overview**

The NOVA Backend is a comprehensive test automation platform built with NestJS, providing real-time browser interaction, test case management, and automated test execution capabilities. The system enables users to create locators, build test actions, compose test cases, and execute them with full browser automation.

## 🏗️ **System Architecture**

```mermaid
graph TB
    subgraph "Frontend Layer"
        FE[Frontend Application]
    end
    
    subgraph "API Gateway"
        API[NestJS REST API]
        WS[WebSocket Gateway]
    end
    
    subgraph "Core Services"
        ISE[ISE Service<br/>Real-time Browser Interaction]
        PW[Playwright Service<br/>Browser Management]
        SS[Screenshot Service<br/>Image Processing]
        LE[Locator Service<br/>Element Management]
        TA[Test Actions Service<br/>Action Management]
        TC[Test Case Service<br/>Test Management]
        TE[Test Executor Service<br/>Execution Engine]
    end
    
    subgraph "Database Layer"
        MONGO[(MongoDB<br/>Documents & Test Data)]
        POSTGRES[(PostgreSQL<br/>Relational Data)]
        REDIS[(Redis<br/>Cache & Sessions)]
    end
    
    FE --> API
    FE --> WS
    API --> ISE
    API --> LE
    API --> TA
    API --> TC
    WS --> ISE
    ISE --> PW
    ISE --> SS
    ISE --> LE
    TE --> PW
    TE --> LE
    TE --> TA
    TC --> TE
    LE --> MONGO
    TA --> MONGO
    TC --> MONGO
```

## 🔄 **Core Workflow: From Context to Test Execution**

### **1. Context & Locator Creation Flow**

```mermaid
sequenceDiagram
    participant User
    participant ISE as ISE Service
    participant PW as Playwright Service
    participant LS as Locator Service
    participant DB as MongoDB
    
    User->>ISE: Create Browser Session
    ISE->>PW: createBrowserSession()
    PW-->>ISE: Return Page Instance
    ISE-->>User: Session Ready
    
    User->>ISE: Click Element (x,y coordinates)
    ISE->>ISE: highlightElementAtCoordinates()
    ISE->>ISE: Generate XPath Locators
    ISE->>ISE: Show Locator Popup
    User->>ISE: Enter Locator Name & Save
    ISE->>LS: addNewLocator()
    LS->>DB: Store Locator with Context
    DB-->>LS: Confirm Save
    LS-->>ISE: Locator Saved
    ISE-->>User: Success Message
```

### **2. Test Action Creation Flow**

```mermaid
sequenceDiagram
    participant User
    participant TAC as Test Actions Controller
    participant TAS as Test Actions Service
    participant DB as MongoDB
    
    User->>TAC: GET /test-actions
    TAC->>TAS: getAllPlaywrightActions()
    TAS-->>TAC: Available Actions List
    TAC-->>User: Return Action Templates
    
    User->>TAC: POST /test-actions/save
    Note over User: TestActionSaveDto with steps
    TAC->>TAS: saveTestAction()
    TAS->>TAS: Validate Action Name (unique)
    TAS->>DB: Save Test Action
    DB-->>TAS: Confirm Save
    TAS-->>TAC: Action Saved
    TAC-->>User: Success Response
```

### **3. Test Case Creation & Execution Flow**

```mermaid
sequenceDiagram
    participant User
    participant TCC as Test Case Controller
    participant TCS as Test Case Service
    participant TES as Test Executor Service
    participant IS as Interpreter Service
    participant SRS as Statement Resolver Service
    participant BE as Base Executor
    participant DB as MongoDB
    
    User->>TCC: POST /test-cases/create
    Note over User: TestCase with Action IDs
    TCC->>TCS: createTestCase()
    TCS->>DB: Save Test Case
    DB-->>TCS: Confirm Save
    TCS-->>TCC: Test Case Created
    TCC-->>User: Success Response
    
    User->>TCC: POST /test-cases/:id/execute
    TCC->>TCS: getTestCaseById()
    TCS->>DB: Fetch Test Case
    DB-->>TCS: Return Test Case
    TCS-->>TCC: Test Case Data
    TCC->>TES: executeTestCase()
    TES->>BE: Create BaseExecutor
    Note over TES,BE: Inject InterpreterService
    BE->>BE: Initialize Browser
    
    loop For Each Action Step
        BE->>IS: interpret(step, context)
        alt Step Type is STATEMENT
            IS->>SRS: resolve(step, context)
            Note over SRS: Handle IF/ELSE/LOOP/ASSIGNMENT
            SRS->>BE: executeStep() for nested steps
        else Step Type is ACTION
            IS->>BE: executeStep(step, context)
        end
        IS-->>BE: InterpreterResult
    end
    
    BE->>BE: Generate Results
    BE-->>TES: Execution Complete
    TES-->>TCC: Results
    TCC-->>User: Execution Response
```

## 🗂️ **Data Flow Architecture**

### **Locator Storage Structure**

```mermaid
erDiagram
    CONTEXT ||--o{ LOCATORS : contains
    LOCATORS ||--o{ LOCATOR_DETAILS : has
    
    CONTEXT {
        string name
        string description
        date createdAt
        boolean isActive
    }
    
    LOCATORS {
        string context
        array locators
    }
    
    LOCATOR_DETAILS {
        string locatorName
        array locators
        boolean isFromIframe
        string iframeSource
        string iframeId
        string iframeSrc
    }
```

### **Test Action Composition**

```mermaid
erDiagram
    TEST_ACTION ||--o{ PLAYWRIGHT_STEPS : contains
    
    TEST_ACTION {
        string actionName
        string context
        string description
        array steps
        number totalSteps
        boolean isActive
        date createdAt
        string createdBy
    }
    
    PLAYWRIGHT_STEPS {
        number stepOrder
        string action
        string actionId
        object parameters
        date modifiedAt
    }
```

### **Test Case Structure**

```mermaid
erDiagram
    TEST_CASE ||--o{ TEST_CASE_ACTIONS : contains
    TEST_CASE_ACTIONS }o--|| TEST_ACTION : references
    
    TEST_CASE {
        string testName
        string testId
        array actions
        string status
        date createdAt
        string createdBy
    }
    
    TEST_CASE_ACTIONS {
        string actionId
        array parameters
    }
```

## 🔧 **Core Services Deep Dive**

### **1. Interactive Streaming Engine (ISE) Service**

**Purpose:** Real-time browser interaction and locator creation
**Location:** `src/modules/ise/services/ise.service.ts`

**Key Capabilities:**
- Multi-user browser session management
- Real-time screenshot streaming
- Element highlighting and locator generation
- WebSocket communication for live interaction

**Core Methods:**
```typescript
// Session Management
createUserSession(userId?: string, sessionDto?: BrowserSessionDto): Promise<string>
closeUserSession(sessionId: string): Promise<void>

// Browser Interaction
handleBrowserEvent(sessionId: string, eventData: any): Promise<any>
highlightElementAtCoordinates(page: Page, x: number, y: number, session: StreamingSessionEntity): Promise<LocatorSaveResult>

// Real-time Communication
streamScreenshot(sessionId: string): Promise<string>
handleKeyDownEvent(page: Page, eventData: any): Promise<void>
```

### **2. Playwright Service**

**Purpose:** Browser automation and session isolation
**Location:** `src/modules/ise/services/playwright.service.ts`

**Architecture:**
```mermaid
graph TB
    A[PlaywrightService] --> B[Single Browser Instance]
    B --> C[Context 1]
    B --> D[Context 2]
    B --> E[Context N]
    C --> F[Page 1]
    D --> G[Page 2]
    E --> H[Page N]
    
    I[User Session 1] --> C
    J[User Session 2] --> D
    K[User Session N] --> E
```

**Core Methods:**
```typescript
createBrowserSession(config: BrowserSessionConfig): Promise<Page>
closeBrowserSession(page: Page): Promise<void>
closeAllSessions(): Promise<void>
getActiveContextsCount(): number
```

### **3. Locator Service**

**Purpose:** Element locator management and XPath generation
**Location:** `src/modules/locators/services/locator.service.ts`

**Locator Generation Strategy:**
```mermaid
graph TB
    A[Element Click] --> B[Generate Multiple Locators]
    B --> C[ID Attribute]
    B --> D[Name Attribute]
    B --> E[Placeholder Text]
    B --> F[Class Names]
    B --> G[XPath by Text]
    B --> H[CSS Selectors]
    
    C --> I[Validate Uniqueness]
    D --> I
    E --> I
    F --> I
    G --> I
    H --> I
    
    I --> J[Return Best Locators]
```

**Core Methods:**
```typescript
addNewLocator(context: string, locatorData: locatorDetails): Promise<any>
findLocatorsByContext(context: string): Promise<LocatorDocument | null>
```

### **4. Test Actions Service**

**Purpose:** Test action templates and step management
**Location:** `src/modules/test-actions/services/test-actions.service.ts`

**Supported Action Types:**
- **Navigation:** Go to URL, Reload Page, Go Back/Forward
- **Mouse:** Click Element, Double Click, Right Click, Hover
- **Keyboard:** Type Text, Press Key, Clear Input
- **Assertions:** Verify Element Visible, Verify Text Content
- **Waits:** Wait for Element, Wait for Text, Wait for URL

**Core Methods:**
```typescript
getAllPlaywrightActions(): Promise<PlaywrightActionDto[]>
saveTestAction(testActionSaveDto: TestActionSaveDto): Promise<any>
getTestActionById(actionId: string): Promise<TestActionDocument | null>
```

### **5. Test Case Service**

**Purpose:** Test case creation and management
**Location:** `src/modules/test-case/service/test-case.service.ts`

**Core Methods:**
```typescript
createTestCase(testCaseData: TestCaseSchema): Promise<TestCaseSchema>
getTestCaseById(id: string): Promise<TestCaseDocument | null>
```

### **6. Test Executor Service**

**Purpose:** Automated test execution engine
**Location:** `src/common/test-executor/service/test-executor.service.ts`

**Execution Flow:**
```mermaid
graph TD
    A[Test Case Execution Request] --> B[Load Test Case]
    B --> C[Initialize Browser Session]
    C --> D[Create Base Executor]
    D --> E[Load Test Actions]
    E --> F[Load Locators by Context]
    F --> G[Execute Steps Sequentially]
    G --> H[Generate Execution Report]
    H --> I[Cleanup Resources]
    I --> J[Return Results]
```

**Core Methods:**
```typescript
executeTestCase(testCase: testCaseInterface): Promise<any>
```

## � **REST API Endpoints**

### **Context Management**
```http
POST   /context           # Create new context
GET    /context           # Get all contexts
```

### **Locator Management**
```http
GET    /locator?context=<name>    # Get locators by context
```

### **Test Actions**
```http
GET    /test-actions              # Get available Playwright actions
POST   /test-actions/save         # Save custom test action
```

### **Test Cases**
```http
POST   /test-cases/create         # Create new test case
GET    /test-cases/:testId        # Get test case by ID
POST   /test-cases/:testId/execute # Execute test case
```

### **ISE (Interactive Streaming Engine)**
```http
POST   /ise/session               # Create browser session
DELETE /ise/session/:sessionId    # Close browser session
POST   /ise/screenshot/:sessionId # Get screenshot
POST   /ise/navigate/:sessionId   # Navigate to URL
```

## 🔌 **WebSocket Events**

### **Real-time Browser Interaction**
```typescript
// Client to Server Events
'browser-event'     // User interactions (click, keypress)
'join-session'      // Join existing session
'leave-session'     // Leave session

// Server to Client Events
'screenshot-update' // Real-time screenshot updates
'locator-saved'     // Locator creation confirmation
'session-closed'    // Session termination
```

## 🗄️ **Database Schema Details**

### **MongoDB Collections**

#### **Contexts Collection**
```json
{
  "_id": "ObjectId",
  "name": "Login Flow",
  "description": "User authentication context",
  "isActive": true,
  "createdAt": "2025-11-11T10:00:00Z",
  "updatedAt": "2025-11-11T10:00:00Z"
}
```

#### **Locators Collection**
```json
{
  "_id": "ObjectId",
  "context": "Login Flow",
  "locators": [
    {
      "locatorName": "username-input",
      "locators": [
        {"type": "id", "locator": "//*[@id='username']"},
        {"type": "name", "locator": "//*[@name='username']"}
      ],
      "isFromIframe": false,
      "iframeSource": "main-document",
      "iframeId": null,
      "iframeSrc": null
    }
  ]
}
```

#### **Test Actions Collection**
```json
{
  "_id": "ObjectId",
  "actionName": "Login Action",
  "context": "Login Flow",
  "description": "Complete login process",
  "steps": [
    {
      "stepOrder": 1,
      "action": "Type Text",
      "actionId": "KEY_001",
      "parameters": {
        "locator": "username-input",
        "text": "{{username}}"
      }
    }
  ],
  "totalSteps": 3,
  "isActive": true,
  "createdAt": "2025-11-11T10:00:00Z",
  "createdBy": "tanmay"
}
```

#### **Test Cases Collection**
```json
{
  "_id": "ObjectId",
  "testName": "User Login Test",
  "testId": "TC-USER-LOGIN-TEST-1731312000000",
  "actions": [
    {
      "actionId": "ObjectId(action_id)",
      "parameters": ["username", "password"]
    }
  ],
  "status": "ACTIVE",
  "createdAt": "2025-11-11T10:00:00Z",
  "createdBy": "tanmay"
}
```

## � **Complete Integration Example**

### **End-to-End Workflow Implementation**

```typescript
// 1. Create Context
async function createTestContext() {
  const contextResponse = await fetch('/context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'E-commerce Checkout',
      description: 'Shopping cart and payment flow'
    })
  });
  return contextResponse.json();
}

// 2. Create Browser Session & Capture Locators
async function capturePageElements() {
  const sessionResponse = await fetch('/ise/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: 'https://example-shop.com',
      width: 1920,
      height: 1080,
      context: 'E-commerce Checkout'
    })
  });
  
  const session = await sessionResponse.json();
  return session.sessionId;
}

// 3. Create Test Action with Captured Locators
async function createTestAction() {
  const actionData = {
    actionName: 'Add Product to Cart',
    context: 'E-commerce Checkout',
    description: 'Select product and add to shopping cart',
    steps: [
      {
        stepOrder: 1,
        action: 'Click Element',
        actionId: 'MOU_001',
        parameters: { locator: 'product-select-btn' }
      },
      {
        stepOrder: 2,
        action: 'Type Text',
        actionId: 'KEY_001',
        parameters: { locator: 'quantity-input', text: '2' }
      },
      {
        stepOrder: 3,
        action: 'Click Element',
        actionId: 'MOU_001',
        parameters: { locator: 'add-to-cart-btn' }
      }
    ],
    created: new Date().toISOString(),
    totalSteps: 3
  };

  const actionResponse = await fetch('/test-actions/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(actionData)
  });
  
  return actionResponse.json();
}

// 4. Create Test Case
async function createTestCase(actionId: string) {
  const testCaseData = {
    testName: 'Complete Purchase Flow',
    actions: [
      { actionId: actionId, parameters: [] }
    ]
  };

  const testCaseResponse = await fetch('/test-cases/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(testCaseData)
  });
  
  return testCaseResponse.json();
}

// 5. Execute Test Case
async function executeTest(testCaseId: string) {
  const executionResponse = await fetch(`/test-cases/${testCaseId}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      headless: false,
      recordVideo: true
    })
  });
  
  return executionResponse.json();
}
```

## ⚙️ **Configuration & Environment**

### **Environment Variables**
```env
# Database Configuration
MONGO_URI=mongodb://localhost:27017/NOVA
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=NOVA
REDIS_HOST=localhost
REDIS_PORT=6379

# Application Settings
PORT=3000
NODE_ENV=development
JWT_SECRET=your-secret-key

# Browser Configuration
BROWSER_HEADLESS=false
BROWSER_SLOW_MO=50
VIDEO_RECORDING=true
```

### **Docker Configuration**
```yaml
# docker-compose.yml
version: '3.8'
services:
  mongodb:
    image: mongo:latest
    ports:
      - "27017:27017"
    environment:
      MONGO_INITDB_DATABASE: NOVA
    
  postgres:
    image: postgres:13
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: NOVA
      POSTGRES_USER: devuser
      POSTGRES_PASSWORD: devpass
    
  redis:
    image: redis:alpine
    ports:
      - "6379:6379"
```

## 📊 **Performance & Scalability**

### **System Performance Metrics**

| Component | Memory Usage | Recommended Limits | Scalability Notes |
|-----------|--------------|-------------------|-------------------|
| **Single Browser** | 50-100MB | 1 per service instance | Shared across all users |
| **Browser Context** | 10-20MB each | 10-50 concurrent | Isolated user sessions |
| **Page Instance** | 5-15MB each | 1-3 per context | Active tabs per user |
| **WebSocket Connections** | 1-2MB each | 100-500 concurrent | Real-time communication |
| **MongoDB Documents** | Variable | Unlimited | Horizontal scaling |

### **Execution Performance**
- **Test Action Execution**: 50-200ms per step
- **Locator Generation**: 100-500ms per element
- **Screenshot Capture**: 50-150ms per frame
- **Session Creation**: 1-3 seconds (browser launch)
- **Test Case Execution**: 5-30 seconds (depends on complexity)

## 🔄 **System Lifecycle Management**

### **Application Startup Sequence**
```mermaid
graph TD
    A[Application Start] --> B[Load Environment Config]
    B --> C[Initialize Database Connections]
    C --> D[Start NestJS Services]
    D --> E[Initialize Module Dependencies]
    E --> F[Start WebSocket Gateway]
    F --> G[API Endpoints Ready]
    G --> H[Health Check Active]
```

### **User Session Lifecycle**
```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> SessionCreating: Create Session Request
    SessionCreating --> Active: Browser Ready
    Active --> Interacting: User Actions
    Interacting --> Active: Action Complete
    Active --> LocatorCreation: Element Click
    LocatorCreation --> Active: Locator Saved
    Active --> Terminated: Session Close
    Terminated --> [*]
    
    Active --> Timeout: Inactivity
    Timeout --> Terminated: Cleanup
```

### **Test Execution Lifecycle**
```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Initializing: Start Execution
    Initializing --> Running: Browser Ready
    Running --> StepExecution: Process Actions
    StepExecution --> Running: Next Step
    StepExecution --> Completed: All Steps Done
    StepExecution --> Failed: Step Error
    Completed --> [*]
    Failed --> [*]
    
    Running --> Paused: Manual Pause
    Paused --> Running: Resume
    Paused --> Cancelled: User Cancel
    Cancelled --> [*]
```

## 🚨 **Troubleshooting Guide**

### **Common Issues & Solutions**

#### **Browser Launch Failures**
```bash
# Symptoms
- "Browser failed to launch" errors
- Service initialization timeouts
- Permission denied errors

# Solutions
npm install playwright
npx playwright install chromium
# For Docker environments
docker exec -it container_name npx playwright install --with-deps chromium
```

#### **Memory Leaks & Resource Issues**
```typescript
// Problem: Sessions not cleaned up properly
// Solution: Implement proper cleanup in service shutdown
async onModuleDestroy() {
  await this.playwrightService.closeAllSessions();
  this.userSessions.clear();
}

// Problem: WebSocket connections accumulating
// Solution: Add connection limits and cleanup
@WebSocketGateway({ 
  cors: true, 
  transports: ['websocket'],
  maxHttpBufferSize: 1e6, // 1MB limit
})
```

#### **Database Connection Issues**
```typescript
// MongoDB Connection Timeout
// Check: Connection string, network accessibility, auth credentials
MONGO_URI=mongodb://username:password@localhost:27017/NOVA?authSource=admin

// Mongoose connection with retry logic
mongoose.connect(mongoUri, {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
});
```

#### **WebSocket Communication Problems**
```typescript
// Problem: Real-time events not received
// Solution: Verify event names and payload structure
socket.emit('browser-event', {
  type: 'click',
  sessionId: 'session_123',
  x: 100,
  y: 200
});

// Problem: Screenshot streaming interrupted
// Solution: Implement reconnection logic
socket.on('disconnect', () => {
  setTimeout(() => socket.connect(), 1000);
});
```

## 🧪 **Testing Strategies**

### **Unit Testing**
```typescript
// Locator Service Tests
describe('LocatorService', () => {
  it('should generate unique XPath locators', async () => {
    const mockElement = { id: 'username', tagName: 'INPUT' };
    const locators = await service.generateLocators(mockElement);
    
    expect(locators).toContain({ type: 'id', locator: '//*[@id="username"]' });
    expect(locators.length).toBeGreaterThan(1);
  });
});

// Test Actions Service Tests
describe('TestActionsService', () => {
  it('should save test action with validation', async () => {
    const actionDto = {
      actionName: 'Login Action',
      context: 'Login Flow',
      steps: [{ stepOrder: 1, action: 'Click', actionId: 'MOU_001' }],
      totalSteps: 1
    };
    
    const result = await service.saveTestAction(actionDto);
    expect(result.actionName).toBe('Login Action');
  });
});
```

### **Integration Testing**
```typescript
// End-to-End Test Flow
describe('Complete Test Execution Flow', () => {
  it('should execute full test case', async () => {
    // 1. Create context
    const context = await contextService.createContext({
      name: 'Integration Test Context'
    });
    
    // 2. Create test action
    const action = await testActionService.saveTestAction({
      actionName: 'Test Action',
      context: context.name,
      steps: [/* test steps */]
    });
    
    // 3. Create test case
    const testCase = await testCaseService.createTestCase({
      testName: 'Integration Test',
      actions: [{ actionId: action._id }]
    });
    
    // 4. Execute test
    const result = await testExecutorService.executeTestCase({
      testId: testCase.testId,
      testName: testCase.testName,
      actions: testCase.actions,
      executionId: `test_${Date.now()}`
    });
    
    expect(result.status).toBe('SUCCESS');
  });
});
```

### **Load Testing**
```typescript
// Performance Testing for Multiple Sessions
describe('Load Testing', () => {
  it('should handle 10 concurrent browser sessions', async () => {
    const sessions = [];
    
    // Create 10 concurrent sessions
    for (let i = 0; i < 10; i++) {
      const sessionPromise = iseService.createUserSession(`user_${i}`, {
        url: 'https://example.com',
        width: 1280,
        height: 720
      });
      sessions.push(sessionPromise);
    }
    
    const sessionIds = await Promise.all(sessions);
    expect(sessionIds.length).toBe(10);
    
    // Cleanup
    for (const sessionId of sessionIds) {
      await iseService.closeUserSession(sessionId);
    }
  });
});
```

## 🔍 **Monitoring & Observability**

### **Application Metrics**
```typescript
// Health Check Endpoint Implementation
@Controller('health')
export class HealthController {
  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly iseService: IseService
  ) {}

  @Get()
  async getHealthStatus() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        browser: {
          running: this.playwrightService.getBrowser() !== null,
          activeContexts: this.playwrightService.getActiveContextsCount(),
          contextIds: this.playwrightService.getContextIds()
        },
        sessions: {
          active: this.iseService.getActiveSessions().length,
          total: this.iseService.getTotalSessions()
        }
      },
      memory: process.memoryUsage(),
      uptime: process.uptime()
    };
  }
}
```

### **Logging Strategy**
```typescript
// Structured Logging with Context
import { Logger } from '@nestjs/common';

export class IseService {
  private readonly logger = new Logger(IseService.name);

  async createUserSession(userId?: string, sessionDto?: BrowserSessionDto) {
    const sessionId = this.generateSessionId(userId);
    
    this.logger.log(`Creating session ${sessionId}`, {
      userId,
      url: sessionDto?.url,
      timestamp: new Date().toISOString(),
      context: sessionDto?.context
    });

    try {
      // Session creation logic
      this.logger.log(`Session ${sessionId} created successfully`);
      return sessionId;
    } catch (error : any) {
      this.logger.error(`Failed to create session ${sessionId}`, {
        error: error.message,
        stack: error.stack
      });
      throw error;
    }
  }
}
```

### **Performance Monitoring**
```typescript
// Custom Metrics Collection
export class MetricsService {
  private sessionMetrics = new Map<string, SessionMetric>();
  
  recordSessionCreation(sessionId: string) {
    this.sessionMetrics.set(sessionId, {
      sessionId,
      createdAt: Date.now(),
      actionsExecuted: 0,
      locatorsCreated: 0,
      errors: 0
    });
  }
  
  recordActionExecution(sessionId: string, duration: number) {
    const metric = this.sessionMetrics.get(sessionId);
    if (metric) {
      metric.actionsExecuted++;
      metric.averageActionTime = (metric.averageActionTime + duration) / 2;
    }
  }
  
  getSessionMetrics(sessionId: string): SessionMetric | undefined {
    return this.sessionMetrics.get(sessionId);
  }
}
```

## 🚀 **Production Best Practices**

### **Security Considerations**
```typescript
// Input Validation and Sanitization
@Post('create-context')
async createContext(@Body() createContextDto: CreateContextDto) {
  // Validate and sanitize input
  const sanitizedName = createContextDto.name
    .trim()
    .replace(/[<>\"']/g, '') // Remove potentially harmful characters
    .substring(0, 100); // Limit length

  if (!sanitizedName) {
    throw new BadRequestException('Context name is required and cannot be empty');
  }

  // Additional validation
  if (!/^[a-zA-Z0-9\s\-_]+$/.test(sanitizedName)) {
    throw new BadRequestException('Context name contains invalid characters');
  }

  return this.contextService.createContext({
    ...createContextDto,
    name: sanitizedName
  });
}
```

### **Resource Management**
```typescript
// Implement Resource Limits and Cleanup
export class ResourceManager {
  private readonly MAX_CONCURRENT_SESSIONS = 50;
  private readonly SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes
  
  async createSession(config: SessionConfig): Promise<string> {
    // Check resource limits
    if (this.getActiveSessionCount() >= this.MAX_CONCURRENT_SESSIONS) {
      throw new ServiceUnavailableException('Maximum concurrent sessions reached');
    }
    
    const sessionId = await this.iseService.createUserSession(config.userId, config);
    
    // Set automatic cleanup timer
    setTimeout(() => {
      this.cleanupSession(sessionId);
    }, this.SESSION_TIMEOUT);
    
    return sessionId;
  }
  
  private async cleanupSession(sessionId: string) {
    try {
      await this.iseService.closeUserSession(sessionId);
      this.logger.log(`Session ${sessionId} cleaned up due to timeout`);
    } catch (error : any) {
      this.logger.error(`Failed to cleanup session ${sessionId}`, error);
    }
  }
}
```

### **Error Handling & Recovery**
```typescript
// Global Exception Filter
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      message = exception.message;
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    // Log error with context
    this.logger.error(`${request.method} ${request.url}`, {
      statusCode: status,
      message,
      stack: exception instanceof Error ? exception.stack : undefined,
      timestamp: new Date().toISOString(),
      userAgent: request.headers['user-agent'],
      ip: request.ip
    });

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      ...(process.env.NODE_ENV === 'development' && {
        stack: exception instanceof Error ? exception.stack : undefined
      })
    });
  }
}
```

### **Database Optimization**
```typescript
// MongoDB Indexes for Performance
// In your module initialization
async onModuleInit() {
  // Create indexes for frequently queried fields
  await this.testCaseModel.collection.createIndex({ testId: 1 }, { unique: true });
  await this.testCaseModel.collection.createIndex({ status: 1, createdAt: -1 });
  await this.testCaseModel.collection.createIndex({ createdBy: 1, createdAt: -1 });
  
  await this.locatorModel.collection.createIndex({ context: 1 });
  await this.locatorModel.collection.createIndex({ 'locators.locatorName': 1 });
  
  await this.testActionModel.collection.createIndex({ actionName: 1 }, { unique: true });
  await this.testActionModel.collection.createIndex({ context: 1, isActive: 1 });
}
```

## � **Deployment & DevOps**

### **Docker Production Setup**
```dockerfile
# Dockerfile
FROM node:18-alpine

# Install Playwright dependencies
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Set Playwright environment
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start:prod"]
```

### **Kubernetes Deployment**
```yaml
# k8s-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: NOVA-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: NOVA-backend
  template:
    metadata:
      labels:
        app: NOVA-backend
    spec:
      containers:
      - name: NOVA-backend
        image: NOVA/backend:latest
        ports:
        - containerPort: 3000
        env:
        - name: MONGO_URI
          valueFrom:
            secretKeyRef:
              name: NOVA-secrets
              key: mongo-uri
        - name: REDIS_HOST
          value: "redis-service"
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
```

### **CI/CD Pipeline**
```yaml
# .github/workflows/deploy.yml
name: Deploy NOVA Backend

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm ci
      - run: npm run test
      - run: npm run test:e2e

  build-and-deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build Docker image
        run: docker build -t NOVA/backend:${{ github.sha }} .
      - name: Deploy to staging
        run: |
          kubectl set image deployment/NOVA-backend \
            NOVA-backend=NOVA/backend:${{ github.sha }}
```

## 📚 **Technology Stack & Dependencies**

### **Core Technologies**
- **Runtime:** Node.js 18+
- **Framework:** NestJS 11.x
- **Language:** TypeScript 5.x
- **Browser Automation:** Playwright 1.56+
- **WebSocket:** Socket.IO 4.8+

### **Databases**
- **Document Store:** MongoDB 8.x with Mongoose 8.x
- **Relational:** PostgreSQL 13+ with TypeORM 0.3.x
- **Cache/Session:** Redis 7.x with ioredis 5.x

### **Development Tools**
- **Validation:** class-validator & class-transformer
- **Testing:** Jest 30.x
- **Linting:** ESLint 9.x with Prettier 3.x
- **Documentation:** Swagger/OpenAPI 3.x

### **Production Dependencies**
```json
{
  "dependencies": {
    "@nestjs/common": "^11.0.1",
    "@nestjs/mongoose": "^11.0.3",
    "@nestjs/websockets": "^11.1.8",
    "playwright": "^1.56.1",
    "socket.io": "^4.8.1",
    "mongoose": "^8.19.3",
    "ioredis": "^5.8.2",
    "class-validator": "^0.14.2",
    "bcrypt": "^6.0.0"
  }
}
```

## 🔄 **Migration & Upgrade Guide**

### **Database Migrations**
```typescript
// migration-scripts/001-add-indexes.ts
export async function up(db: Db) {
  // Add performance indexes
  await db.collection('TestCase').createIndex({ testId: 1 }, { unique: true });
  await db.collection('TestAction').createIndex({ actionName: 1 }, { unique: true });
  await db.collection('Locators').createIndex({ context: 1 });
}

export async function down(db: Db) {
  // Rollback indexes
  await db.collection('TestCase').dropIndex({ testId: 1 });
  await db.collection('TestAction').dropIndex({ actionName: 1 });
  await db.collection('Locators').dropIndex({ context: 1 });
}
```

### **API Versioning**
```typescript
// Support for API versioning
@Controller({ path: 'test-cases', version: '1' })
export class TestCaseV1Controller {
  // Version 1 implementation
}

@Controller({ path: 'test-cases', version: '2' })
export class TestCaseV2Controller {
  // Version 2 with breaking changes
}
```

## 🔍 **API Documentation**

### **OpenAPI/Swagger Integration**
```typescript
// main.ts - Swagger setup
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

const config = new DocumentBuilder()
  .setTitle('NOVA Backend API')
  .setDescription('Comprehensive test automation platform API')
  .setVersion('1.0')
  .addTag('Context', 'Test context management')
  .addTag('Locators', 'Element locator operations')
  .addTag('Test Actions', 'Test action templates')
  .addTag('Test Cases', 'Test case management')
  .addTag('ISE', 'Interactive Streaming Engine')
  .addBearerAuth()
  .build();

const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup('api-docs', app, document);
```

### **API Response Examples**
```typescript
// Context API Response
{
  "success": true,
  "data": {
    "_id": "6734d2e1f8b9a123456789ab",
    "name": "E-commerce Flow",
    "description": "Shopping and checkout process",
    "isActive": true,
    "createdAt": "2025-11-11T10:00:00.000Z"
  },
  "message": "Context created successfully"
}

// Test Execution Response
{
  "success": true,
  "data": {
    "executionId": "exec-TC-LOGIN-TEST-1731312000000",
    "status": "SUCCESS",
    "testName": "User Login Test",
    "duration": 15.6,
    "stepsExecuted": 5,
    "videoPath": "test-results/exec-TC-LOGIN-TEST-1731312000000/videos/",
    "screenshots": ["step1.png", "step2.png", "step3.png"]
  },
  "message": "Test execution completed successfully"
}
```

---

## 📞 **Support & Contribution**

### **Getting Help**
1. **Documentation:** Check this comprehensive guide first
2. **Issues:** Create GitHub issues for bugs or feature requests
3. **Discussions:** Use GitHub Discussions for questions
4. **Code Review:** All contributions require peer review

### **Contributing Guidelines**
1. Fork the repository and create feature branches
2. Follow TypeScript and ESLint configuration
3. Add comprehensive tests for new features
4. Update documentation for API changes
5. Ensure all CI/CD checks pass

### **Release Process**
- **Semantic Versioning:** MAJOR.MINOR.PATCH
- **Release Notes:** Auto-generated from commit messages
- **Testing:** Comprehensive test suite before release
- **Deployment:** Automated through CI/CD pipeline

---

**Last Updated:** November 11, 2025  
**Version:** 1.0.0  
**Project:** NOVA No-Code Visual Automation  
**Maintainer:** NOVA Development Team  
**License:** UNLICENSED