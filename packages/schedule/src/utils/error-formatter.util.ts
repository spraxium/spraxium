export class ErrorFormatter {
  static format(error: unknown): string {
    try {
      if (error instanceof Error) {
        if (typeof error.stack === 'string' && error.stack.length > 0) return error.stack;
        if (typeof error.message === 'string' && error.message.length > 0) return error.message;
      }

      const formatted = String(error);
      return formatted.length > 0 ? formatted : 'Unknown error';
    } catch {
      try {
        return Object.prototype.toString.call(error);
      } catch {
        return 'Unknown error';
      }
    }
  }
}
