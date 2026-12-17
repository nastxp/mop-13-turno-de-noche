interface Window {
  readonly mopDesktop?: {
    readonly server: string;
    readonly local: boolean;
    read(): string | null;
    write(text: string): boolean;
  };
}
