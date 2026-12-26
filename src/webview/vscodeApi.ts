interface TaskerApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): TaskerApi;

declare global {
  interface Window {
    taskerApi?: TaskerApi;
  }
}

export const taskerApi = window.taskerApi ?? acquireVsCodeApi();
window.taskerApi = taskerApi;
