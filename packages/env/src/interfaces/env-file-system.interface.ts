export interface EnvFileSystem {
  isRegularFile(filePath: string): boolean;
  readFile(filePath: string): string;
}
