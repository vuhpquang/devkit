/** One example per kind of diagram, short enough to edit into your own. */
export const TEMPLATES: { id: string; label: string; code: string }[] = [
  {
    id: "flowchart",
    label: "Flowchart",
    code: `flowchart TD
  A[Push to main] --> B{Tests pass?}
  B -- yes --> C[Build]
  B -- no --> D[Fix it]
  D --> A
  C --> E([Release])
`,
  },
  {
    id: "sequence",
    label: "Sequence",
    code: `sequenceDiagram
  participant App
  participant API
  participant DB
  App->>API: POST /login
  API->>DB: find user
  DB-->>API: user
  alt password matches
    API-->>App: 200 + token
  else
    API-->>App: 401
  end
`,
  },
  {
    id: "er",
    label: "Entity relationship",
    code: `erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_LINE : contains
  PRODUCT ||--o{ ORDER_LINE : "is in"
  USER {
    int id PK
    string email
  }
  ORDER {
    int id PK
    int user_id FK
    date created_at
  }
`,
  },
  {
    id: "class",
    label: "Class",
    code: `classDiagram
  class Shape {
    <<interface>>
    +area() number
  }
  class Circle {
    +radius: number
    +area() number
  }
  class Square {
    +side: number
    +area() number
  }
  Shape <|.. Circle
  Shape <|.. Square
`,
  },
  {
    id: "state",
    label: "State",
    code: `stateDiagram-v2
  [*] --> Idle
  Idle --> Loading: open
  Loading --> Ready: loaded
  Loading --> Failed: error
  Failed --> Loading: retry
  Ready --> [*]
`,
  },
  {
    id: "gantt",
    label: "Gantt",
    code: `gantt
  title Release plan
  dateFormat YYYY-MM-DD
  section Build
  Design      :done, d1, 2026-01-05, 4d
  Code        :active, c1, after d1, 8d
  section Ship
  Test        :t1, after c1, 3d
  Release     :milestone, after t1, 0d
`,
  },
  {
    id: "mindmap",
    label: "Mind map",
    code: `mindmap
  root((DevKit))
    Formatters
      JSON
      SQL
    Playgrounds
      Mermaid
      Excalidraw
`,
  },
  {
    id: "git",
    label: "Git graph",
    code: `gitGraph
  commit
  branch feature
  commit
  commit
  checkout main
  merge feature
  commit tag: "v1.0"
`,
  },
  {
    id: "pie",
    label: "Pie",
    code: `pie title Bundle size
  "App" : 42
  "Libraries" : 51
  "Fonts" : 7
`,
  },
];
