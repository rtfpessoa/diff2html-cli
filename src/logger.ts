type LogParam = string | number | object;

export function print(message: string, ...params: LogParam[]): void {
  console.log(message, ...params);
}

export function warn(message: string, ...params: LogParam[]): void {
  console.warn(message, ...params);
}

export function error(message: string, ...params: LogParam[]): void {
  console.error(message, ...params);
}
