# Diagram Builder - C4 Architecture Documentation

## System Context (C4 Level 1)

```mermaid
C4Context
    title Diagram Builder - System Context\n3D Codebase Visualization Platform
    
    Person_Developer(Developer, "Software Developer")
    Person_DataScientist(DataScientist, "Data Scientist / Researcher")
    Person_Architect(Architect, "System Architect")
    
    Container_UI(WebUI, "Web UI", "React 19 + react-three-fiber", "3D Canvas Renderer")
        System_DiagramBrowser(DiagramBrowser, "Interactive Diagram Browser", "Graph exploration with spatial positioning")
            
    Container_API(API,"REST API + WebSocket Server", "Express + Socket.IO", "8741")
        System_GraphAPI(GraphAPI, "Neo4j Graph API", "CRUD operations on code dependency graphs")
        
    Container_CLI(ClTool, "CLI Tool", "TypeScript Node.js", "Headless parsing & export")
        
    Container_Core(CoreLib, "@diagram-builder/core Library", "Shared types & utilities", "Library package")
        Component_IVM(IVM, "Image View Manager", "WebGL/OffscreenCanvas rendering")
        Component_LayoutEngine(LayoutEngine, "Graph Layout Engine", "Force-directed layout calculations")
        
    Container_Parser(ParserLib,"@diagram-builder/parser Library", "Tree-sitter based parser", "AST generation")
        Component_TSParser(TSParse,"TypeScript Parser","tree-sitter-typescript","AST extraction")
        
    Container_Database(GraphDB,"Neo4j Graph Database", "Graph database", "7474/7687")
        Node_Repo(RepoNode, "Repository Nodes", "", "Codebase entities")
        Node_Files(FileNodes, "File Nodes", "", "Source files")
        Node_Deps(DepNodes, "Dependency Edges", "", "Relationships between files")
        
    Container_Cache(RedisCache,"Redis Cache", "In-memory cache", "6379")
        
    Container_Grafana(Observability, "Grafana Dashboard", "Metrics & logs visualization", "8743")
    Container_Jaeger(JaegerTrace,"Jaeger Tracing", "Distributed tracing", "16686")
    
    Enterprise_Boundary_DevOps("Kubernetes Cluster Boundary", "$$EKS/AWS EKS$$") {
        [Docker Compose](LocalDev,"Local Development Stack", "")
        Container_K8s(API,"API Service", "Kubernetes Deployment")
        Container_K8s(UI,"UI Service", "Kubernetes Deployment")
        Container_K8s(Neo4j,"Neo4j Persistent", "StatefulSet with PVC")
        Container_K8s(Redis,"Redis Cache", "StatefulSet with PVC")
    }
    
    Boundary_DockerCompose(DockerCompose,"Docker Compose Stack","docker compose up -d") {
        Service_Neo4j(NEO4J, "neo4j", "Graph database container")
        Service_Redis(RDS, "redis", "Cache layer container")
        Service_API(API_SVC, "api", "API service container")
        Service_UI(UI_SVC, "ui", "UI service container")
    }

    Rel_Developer_CLI(Developer, CLI, "Parse local repos", "")
    Rel_Developer_UI(Developer, WebUI, "View interactive diagrams", "")
    Rel_DataScientist_UI(DataScientist, WebUI, "Analyze code relationships", "")
    
    Rel_CLI_Core(ClTool, CoreLib, "Uses core library functions", "")
    Rel_CLI_Parser(ClTool, ParserLib, "Parses source files", "")
    
    Rel_API_Core(API, CoreLib, "Shares core types & utilities", "")
    Rel_API_Parser(API, ParserLib, "Gets parsed AST data", "")
    Rel_API_GraphDB(API, GraphDB, "Reads/writes graph database", "")
    Rel_API_Redis(API, RedisCache, "Caches query results", "")
    
    Rel_UI_API(WebUI, API, "REST + WebSocket connections", "")
    Rel_UI_IVM(WebUI, IVM, "Uses WebGL rendering engine", "")
    
    Rel_Grafana_API(Observability, API, "Collects metrics", "")
    Rel_Jaeger_API(JaegerTrace, API, "Receives trace spans", "")

```

## Container Level (C4 Level 2)

```mermaid
C4Container
    title Diagram Builder - Container Level Architecture
    
    Person_Access(AccessUser, "Developer / Analyst")
    
    System_DiagramPlatform(DiagramPlatform, "Diagram Builder Platform", "3D codebase visualization and dependency graph exploration system")
        
    Container_UI(WebUI, "Web UI", "React 19 + Vite + react-three-fiber\nThree.js renderer", "Browser-based 3D canvas")
        Component_3DScene(ThreeScene,"Three.js Scene Graph","scene.graph","Spatial node hierarchy")
        Component_CameraSystem(CamSystem, "Camera Controls", "Orbit/Pan/Zoom", "$$FOV 75°$$")
        Component_NodeRenderer(NodeRender, "Node Renderer", "React-three-fiber components", "$$Mesh + Text geometry$$")
        Component_InteractionSys(Interaction,"Interaction Handler","raycaster","Pan/zoom/drag selection")
        
    Container_API(API,"REST API Server", "Express 4.x\nSocket.IO v4", "Port 8741")
        Component_Routes(Routes, "API Routes", "/api/v1/*", "$$Graph CRUD$$")
        Component_Auth(Auth,"JWT Authentication","jsonwebtoken","Bearer token auth")
        Component_GraphQueries(GraphQry, "Neo4j Query Builder", "Cypher generation", "")
        Component_WebSocket(WS,"WebSocket Server","socket.io","Realtime collaboration")
        
    Container_CLI(ClTool, "CLI Tool", "Node.js + TypeScript\nCommand-line parser", "$$diagram-builder parse$$")
        Component_CommandParser(CmdParse, "Command Parser", "Args/flags handling", "")
        
    Container_Core(CoreLib, "@diagram-builder/core", "Shared library codebase", "NPM package")
        Component_IVM(IVM, "Image View Manager", "WebGL rendering context", "OffscreenCanvas")
        Component_LayoutEngine(LayoutEngine, "Force-directed layout", "D3 force simulation", "")
        Component_ColorScheme(ColorSys, "Color Scheme Generator", "Semantic coloring", "Category palette")
        
    Container_Parser(ParserLib,"@diagram-builder/parser", "Tree-sitter parser library", "NPM package")
        Component_TSParser(TSParse,"TypeScript Parser","tree-sitter-typescript","TS/JS AST extraction")
        Component_ASTConverter(ASTConvert, "AST to Graph Converter", "Tree to Neo4j nodes", "")
        
    Container_Database(GraphDB,"Neo4j Database", "Neo4j 5.x Graph DB", "7474/7687")
        Node_CodeFiles(FileNodes, "File Nodes", "neo4j:Node", "$$source files$$")
        Node_Imports(ImportEdges, "Import Edges", "neo4j:RELATIONSHIP", "$$dependencies$$")
        
    Container_Redis(RedisCache,"Redis Cache", "Redis 7.x In-memory", "6379")
        
    Rel_Access_System(AccessUser, DiagramPlatform, "", "")
    
    Rel_Access_UI(AccessUser, WebUI, "Browses visualizations", "HTTPS/TLS")
    Rel_UI_API(WebUI, API, "REST + WebSocket", "")
    
    Rel_CLI_ParserCommands(ClTool, TSParser, "Parses TypeScript files", "")
    Rel_CLI_ConverterOutput(ClTool, ASTConverter, "Generates graph data", "")
    
    Rel_API_GraphDB(API, GraphDB, "Cypher queries", "Bolt protocol")
    Rel_API_RedisCache(API, RedisCache, "Cache GET/SET", "")
    Rel_API_CoreLib(API, CoreLib, "Type imports", "")
    
    Rel_API_WS(WebSocket, API, "Handles connections", "")

```

## Component Level (C4 Level 3)

```mermaid
C4Component
    title Diagram Builder - Core Components Deep Dive
    
    Container_System(System,"API Server System", "Express application")
        Component_Server(Server, "Express Server", "Server.ts main file")
            Component_RouteHandler(RouteHandler, "Route Handlers", "HTTP request handling", "")
            Component_Middleware(Middleware, "Middleware Stack", "CORS/Auth/RateLimit", "")
            Component_ErrorHandler(ErrorHandle, "Error Handler", "Try/catch + express-error", "")
            
        Container_Component_WebSocket(WSComp,"WebSocket Module", "")
            Component_WSRoom(RoomManager, "Room Manager", "Socket rooms per file", "")
            Component_WSEvents(Events, "Event Emitters", "broadcast/subscribe", "")
        
        Container_Component_Queries(QueryComp,"Neo4j Query Module", "")
            Component_CypherBuilder(Cypher, "Cypher Builder", "Query generation", "")
            Component_Transformer(Transformer, "Result Transformer", "Graph to JSON conversion", "")
            
    Container_System(UI,"UI Application System", "Vite + React app")
        Component_App(App, "React App", "App.tsx entry point")
            Component_Router(Router, "React Router v7", "Client-side routing", "")
            Component_CanvasManager(Canvas, "Canvas Manager", "GL/OffscreenCanvas creation", "")
            
        Container_Component_Three(ThreeComp,"Three.js Integration", "")
            Component_Fiber(Fiber, "React Three Fiber", "React-to-Three bridge", "")
            Component_MeshSystem(MeshSys, "Mesh System", "Node mesh generation", "$$InstancedMesh$$")
            Component_LightningLight(LightSys, "Lighting System", "Ambient + Directional", "PBR materials")
            
    Container_System(Core,"Core Library System", "TypeScript library")
        Component_IVMManager(IVMManager, "IVM Manager", "Image view creation/destruction", "")
        Component_LayoutCalc(LayoutCalc, "Layout Calculator", "Force-directed iterations", "t=0.85 damping")
        
    Rel_Server_Core(Server, CoreLib, "", "")
    Rel_Server_Routes(Server, RouteHandler, "", "")
    Rel_Server_WS(WSComp, Server, "", "")
    Rel_Server_Query(QueryComp, Server, "", "")
    
    Rel_UI_Fiber(App, Fiber, "", "")
    Rel_UI_Canvas(Canvas, IVMManager, "", "")

```

## Infrastructure Deployment (C4 Level 4)

```mermaid
C4Deployment
    title Diagram Builder - Kubernetes Deployment Topology
    
    Boundary_External_Net("Public Internet", "External Network") {
        LoadBalancer_ALB(ALB,"AWS ALB","Application Load Balancer","80/443 TLS Termination")
    }
    
    Container_K8s_Cluster(K8s,"EKS Cluster", "Kubernetes v1.30+", "$$aws-eks$$") {
        Namespace_Development("namespace: development") {
            Deployment_API(DeployAPI, "api-deployment", "Node.js API server", "replica:2")
                Container_Pod_API(API_Pod, "api-pod", "")
                    Component_Node_API(API_Node, "nodejs-api", "container runtime")
                        [ServiceAccount](SA_API, "service-account", "", "cluster-wide RBAC")
                        [SecretsDB](SecretAPI,"api-secrets", "Kubernetes Secrets", "JWT keys")
            
            Service_Api_Service(SvcAPI,"api-service", "ClusterIP service","targetPort:8741")
            Ingress_API(IngAPI, "api-ingress", "AWS ALB listener","backendRef: api-service")
        }
        
        Namespace_UI("namespace: ui") {
            Deployment_Ui(DeployUI, "ui-deployment", "React SPA container", "replica:2")
                Container_Pod_UI(UI_Pod, "ui-pod", "")
                    Component_Node_UI(UI_Node, "nodejs-static-server", "serving SPA assets")
                    [ServiceAccount](SA_UI, "service-account", "", "")
            
            Service_Ui_Service(SvcUI,"ui-service","ClusterIP service","targetPort:80")
            Ingress_UI(IngUI, "ui-ingress", "AWS ALB listener", "backendRef: ui-service")
        }
        
        Namespace_Data("namespace: data") {
            StatefulSet_Neo4j(StatefulNEO4J, "neo4j-statefulset", "Neo4j graph DB", "persistentVolumeClaim:neo4j-pvc")
                Container_Pod_Neo4j(NEO4J_Pod, "neo4j-pod", "")
                    Component_DB_Container(Neo4jNode,"neo4j-container","image:neo4j:latest","APOC plugin")
                        [PersistentVolume](PVC_NEO4J, "neo4j-pvc", "100Gi PVC", "data directory")
            
            Service_GraphDB(SvcNEO4J,"neo4j-service","ClusterIP service","targetPort:7474")
        }
        
        StatefulSet_Redis(StatefulRDS, "redis-statefulset", "Redis cache", "replica:1,haproxy enabled")
            Container_Pod_Redis(RDS_Pod, "redis-pod", "")
                Component_DB_Container(RedisNode,"redis-container","image:redis:7-alpine","cluster mode")
                
            Service_Cache(SvcRDS,"redis-service","ClusterIP service","targetPort:6379")
        }
        
        Namespace_Observability("namespace: observability") {
            Deployment_Prometheus(DepProm, "prometheus-deployment", "Metrics collector", "DaemonSet for node_exporter")
                Container_Pod_Metrics(PromPod,"prometheus-pod","image:prom/prometheus:v3.1.0","configMap scraping")
                    [VolumeMount](VolProm, "prometheus-data", "50Gi PVC", "")
                    
            Deployment_Grafana(DepGraf, "grafana-deployment", "Dashboard visualization", "replica:2")
                Container_Pod_Dashboard(GrafPod,"grafana-pod","image:grafana/grafana:11.4.0","dashboards/provisioning")
                    [VolumeMount](VolGraf, "grafana-data", "30Gi PVC", "/var/lib/grafana")
            
            Deployment_Jaeger(DepJaeger, "jaeger-deployment", "Distributed tracing", "")
                Container_Pod_Trace(JaegerPod,"jaeger-pod","image:jaegertracing/jaeger:2.1.0","collector UI")
                
            Deployment_Loki(DepLoki, "loki-deployment", "Log aggregation", "")
                Container_Pod_Logs(LokiPod,"loki-pod","image:grafana/loki:3.3.2","log collection")
                
            DaemonSet_NodeExporter(DaemonNode,"node-exporter-daemonset", "Node metrics collector", "running on every node")
                [ServiceMonitor](MonNode, "serviceMonitor", "", "targets: all nodes")
        }
        
        Container_K8s_Network(Istio,"Istio Service Mesh","Sidecar injection enabled", "")
            Component_Sidecar(SidecarAPI, "api-sidecar", "envoy-proxy","traffic management")
            Component_Sidecar(SidecarUI, "ui-sidecar", "envoy-proxy","traffic management")
        }
    }

    Rel_ALB_API(ALB, Ingress_API, "", "")
    Rel_ALB_UI(ALB, Ingress_UI, "", "")
    
    Rel_DeployAPI_Pod(DeployAPI, API_Pod, "manages pods", "")
    Rel_DeployUI_Pod(DeployUI, UI_Pod, "manages pods", "")
    Rel_StatefulNEO4J_Pod(StatefulNEO4J, NEO4J_Pod, "manages pods", "")
    
    Rel_SvcAPI_DeployAPI(SvcAPI, DeployAPI, "", "")
    Rel_SvcUI_DeployUI(SvcUI, DeployUI, "", "")
    Rel_SvcNEO4J_StatefulNEO4J(SvcNEO4J, StatefulNEO4J, "", "")

```

## Architecture Notes

### Package Structure

| Package | Purpose | Key Dependencies |
|---------|---------|------------------|
| `@diagram-builder/core` | Shared library (IVM, layout engine, exporters) | - |
| `@diagram-builder/parser` | Tree-sitter parser (JS/TS support) | tree-sitter |
| `@diagram-builder/api` | REST API + WebSocket server | express, neo4j-driver, socket.io |
| `@diagram-builder/cli` | CLI tool for headless parsing | - |
| `@diagram-builder/ui` | Web UI (Vite + React 19) | react-three-fiber, three |

### Technology Stack

- **Frontend**: React 19, Vite, Three.js, react-three-fiber
- **Backend**: Express.js, TypeScript
- **Database**: Neo4j 5.x (graph storage), Redis 7.x (caching)
- **Infrastructure**: Docker Compose / Kubernetes (EKS)
- **Observability**: Prometheus, Grafana, Jaeger, Loki

### Port Configuration

| Service | Internal Port | External Port | Protocol |
|---------|--------------|---------------|----------|
| Neo4j HTTP | 7474 | 7474 | HTTP |
| Neo4j Bolt | 7687 | 7687 | TCP |
| API | 8741 | 8741 | HTTP/TLS |
| UI | 80 | 8742 | HTTP |
| Grafana | 3000 | 8743 | HTTP |
| Jaeger | 16686 | 16686 | HTTP |
| Prometheus | 9090 | 9090 | HTTP |

### Security Considerations

- JWT-based authentication for API endpoints
- Rate limiting on API routes
- CORS configuration for cross-origin requests
- Redis caching for performance optimization
- Container isolation via Kubernetes namespaces
