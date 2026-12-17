interface Window {
  readonly mopDesktop?: {
    readonly server: string;
    readonly local: boolean;
    readonly steam?: {
      invited(): boolean;
      send(message: unknown): void;
      listen(callback: (message: {t:string}) => void): () => void;
    };
    read(): string | null;
    write(text: string): boolean;
  };
}
