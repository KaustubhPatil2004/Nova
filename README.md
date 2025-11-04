# ACCELQ Backend

A robust NestJS backend application with PostgreSQL, MongoDB, and Redis integration.

## 🚀 Features

- **NestJS Framework** - Scalable Node.js server-side applications
- **Multi-Database Support**:
  - PostgreSQL with TypeORM for relational data
  - MongoDB with Mongoose for document storage
  - Redis for caching and session management
- **Environment Configuration** - Separate configs for development and production
- **User Management** - Complete CRUD operations for users
- **Type Safety** - Full TypeScript support
- **Code Quality** - ESLint + Prettier configuration
- **Testing** - Unit and E2E testing setup
- **Docker Support** - Docker Compose for local development

## 📋 Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Docker & Docker Compose (for databases)
- PostgreSQL (if not using Docker)
- MongoDB (if not using Docker)
- Redis (if not using Docker)

## 🛠️ Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd backend
```

2. **Install dependencies**
```bash
npm install
```

3. **Environment Setup**
```bash
# Copy environment file
cp .env.development .env

# Update environment variables as needed
```

4. **Start databases with Docker**
```bash
docker-compose up -d
```

## 🔧 Configuration

### Environment Variables

The application uses environment-specific configuration files:

- `.env.development` - Development environment
- `.env.production` - Production environment

Key environment variables:
```env
NODE_ENV=development

# PostgreSQL
POSTGRES_USER=devuser
POSTGRES_PASSWORD=devpass
POSTGRES_DB=devdb
POSTGRES_HOST=localhost
POSTGRES_PORT=5432

# MongoDB
MONGO_URI=mongodb://localhost:27017/accelq

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Application
PORT=3000
JWT_SECRET=your-secret-key
```

## 🏃‍♂️ Running the Application

### Development
```bash
npm run start:dev
```

### Production
```bash
npm run build
npm run start:prod
```

### Debug Mode
```bash
npm run start:debug
```

## 📁 Project Structure

```
src/
├── app.module.ts              # Root application module
├── main.ts                    # Application entry point
├── config/
│   └── env.configuration.ts   # Environment configuration loader
├── database/
│   ├── mongo/
│   │   └── mongo.module.ts    # MongoDB connection module
│   ├── postgres/
│   │   ├── postgres.module.ts      # PostgreSQL connection module
│   │   └── postgres.providers.ts   # TypeORM data source
│   └── redis/
│       ├── redis.module.ts         # Redis connection module
│       └── redis.providers.ts      # Redis client provider
├── modules/
│   └── module-name/
│       ├── controller/
│       │   └── module-name.controller.ts # HTTP endpoints
│       ├── services/
│       │   └── module-name.service.ts    # business logic
│       ├── entities/
│       │   └── module-name.entity.ts     # TypeORM entity/model
│       ├── dtos/
│       │   ├── dto-name1.dto.ts  
│       │   └── dto-name2.dto.ts  
│       └── module-name.module.ts         # module definition
└── common/                    # Shared utilities and guards
```

## 📡 API Endpoints

### Users
- `POST /users` - Create a new user
- `GET /users` - Get all users
- `GET /users/:id` - Get user by ID

### Example Request
```bash
# Create a user
curl -X POST http://localhost:3000/users \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "username": "johndoe",
    "password": "securepassword",
    "firstName": "John",
    "lastName": "Doe"
  }'
```

## 🧪 Testing

### Unit Tests
```bash
npm run test
```

### E2E Tests
```bash
npm run test:e2e
```

### Test Coverage
```bash
npm run test:cov
```

### Watch Mode
```bash
npm run test:watch
```

## 🔍 Code Quality

### Linting
```bash
npm run lint
```

### Formatting
```bash
npm run format
```

## 🐳 Docker

Start the required services:
```bash
docker-compose up -d
```

Stop services:
```bash
docker-compose down
```

## 🗄️ Database

### PostgreSQL
- **Purpose**: Primary relational database for user data
- **ORM**: TypeORM
- **Features**: Auto-sync, migrations, entity relationships

### MongoDB  
- **Purpose**: Document storage for analytics and logs
- **ODM**: Mongoose
- **Features**: Flexible schema, aggregation pipelines

### Redis
- **Purpose**: Caching, session storage, job queues
- **Features**: High-performance key-value store

## 📚 Available Scripts

| Script | Description |
|--------|-------------|
| `npm run build` | Build the application |
| `npm run start` | Start the application |
| `npm run start:dev` | Start in development mode with hot reload |
| `npm run start:debug` | Start in debug mode |
| `npm run start:prod` | Start the production build |
| `npm run lint` | Run ESLint |
| `npm run format` | Format code with Prettier |
| `npm run test` | Run unit tests |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:cov` | Run tests with coverage |
| `npm run test:e2e` | Run end-to-end tests |

## 🏗️ Architecture

The application follows a modular architecture:

1. **Database Layer**: Multi-database setup with PostgreSQL, MongoDB, and Redis
2. **Service Layer**: Business logic and data access
3. **Controller Layer**: HTTP request handling and validation
4. **DTO Layer**: Data validation and transformation
5. **Entity Layer**: Database models and relationships

## 🔐 Security

- Input validation using class-validator
- Password hashing with bcrypt
- JWT authentication ready
- Environment-based configuration
- Type-safe database operations

## 🚀 Deployment

### Build for Production
```bash
npm run build
```

### Environment Variables
Ensure all production environment variables are set in `.env.production`

### Database Migration
```bash
# Run any pending migrations
npm run migration:run
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the UNLICENSED License.

## 📞 Support

For support and questions, please contact the development team.

## 📖 Glossary

### Acronyms & Abbreviations

| Abbreviation | Full Form | Description |
|--------------|-----------|-------------|
| ISE | Interactive Streaming Engine | Core engine for real-time data streaming and processing |
| DTO | Data Transfer Object | Object that carries data between processes |
| JWT | JSON Web Token | Compact token format for secure information transmission |
| ODM | Object Document Mapper | Programming technique for MongoDB document mapping |
| ORM | Object Relational Mapping | Programming technique for database table mapping |

---

**Tech Stack**: NestJS, TypeScript, PostgreSQL, MongoDB, Redis, TypeORM, Mongoose, Docker
---

**Tech Stack**: NestJS, TypeScript, PostgreSQL, MongoDB, Redis, TypeORM, Mongoose, Docker