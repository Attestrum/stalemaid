// Failure accumulation and rendering (human + JSON).

export interface Failure {
  file: string;
  check: string;
  message: string;
}

export class CheckReport {
  checksRun = 0;
  failures: Failure[] = [];
  constructor(public strict: boolean) {}

  recordCheck(): void {
    this.checksRun++;
  }

  recordFailure(file: string, check: string, message: string): void {
    this.failures.push({ file, check, message });
  }

  ok(): boolean {
    return this.failures.length === 0;
  }

  exitCode(): number {
    return this.ok() ? 0 : 1;
  }

  toHuman(): string {
    const head = `stalemaid: ${this.checksRun} checks run, ${this.failures.length} failure(s)${
      this.strict ? " [strict]" : ""
    }`;
    const lines = this.failures.map(
      (f) => `  FAIL [${f.check}] ${f.file}: ${f.message}`,
    );
    return [head, ...lines].join("\n");
  }

  toJson(): string {
    return JSON.stringify({
      checks_run: this.checksRun,
      failures: this.failures,
      strict: this.strict,
      ok: this.ok(),
    });
  }
}
