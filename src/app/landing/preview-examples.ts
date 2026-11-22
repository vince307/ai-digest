// Static, invented sample content for the landing preview (labelled „dane przykładowe”); no engine data.
export type PreviewExample = {
  id: string;
  label: string;
  avatar: string;
  source: string;
  duration: string;
  title: string;
  summary: string;
  action: string;
  tags: string[];
  question: string;
  answer: string;
  code: string;
};

export const PREVIEW_EXAMPLES: PreviewExample[] = [
  {
    id: "hooks",
    label: "Claude Code",
    avatar: "CC",
    source: "Claude Code · Film",
    duration: "18 min",
    title: "Claude Code hooks: automate your review loop",
    summary:
      "Hooki uruchamiają testy i lint po zmianach agenta. Zamiast pamiętać o kontroli jakości, wpisujesz ją w swój codzienny workflow.",
    action: "Zacznij od jednego hooka: uruchom typecheck po edycji pliku TypeScript.",
    tags: ["Claude Code", "Automatyzacja", "TypeScript"],
    question: "Jak zastosować to w moim stacku Next.js?",
    answer: "Oddziel szybkie sprawdzenie typów od pełnego buildu. Hook powinien dawać feedback w kilka sekund.",
    code: "pnpm exec tsc --noEmit",
  },
  {
    id: "mcp",
    label: "MCP",
    avatar: "M",
    source: "MCP w praktyce · Wpis na blogu",
    duration: "6 min czytania",
    title: "MCP: narzędzia, które rozumie Twój agent",
    summary:
      "MCP łączy agenta z narzędziami i danymi. Dobry punkt startu to wąski zakres uprawnień i jedno konkretne zadanie.",
    action: "Udostępnij agentowi odczyt dokumentacji projektu. Na początek bez operacji zapisu.",
    tags: ["MCP", "Integracje", "Node.js"],
    question: "Od jakiej integracji zacząć w zespole?",
    answer:
      "Wybierz źródło, do którego często zaglądacie. Zdefiniuj jedno narzędzie do wyszukiwania i sprawdź jakość odpowiedzi.",
    code: 'search_docs({ query: "auth flow" })',
  },
  {
    id: "agents",
    label: "Agenci",
    avatar: "A",
    source: "Agent workflows · Film",
    duration: "24 min",
    title: "Małe zadania, lepsi agenci: od planu do PR-a",
    summary:
      "Skuteczny workflow dzieli pracę na plan, implementację i weryfikację. Każdy etap ma jasno określony rezultat.",
    action: "Daj agentowi mały ticket, kryteria akceptacji i komendę weryfikującą wynik.",
    tags: ["Agenci", "Workflow", "Code review"],
    question: "Jak ocenić, czy taki workflow nam pomaga?",
    answer: "Porównaj czas od ticketu do gotowego PR-a i liczbę poprawek po review. Zacznij od kilku podobnych zadań.",
    code: "plan → implement → verify → review",
  },
];
