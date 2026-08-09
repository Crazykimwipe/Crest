interface ServiceWorkerRegistrationLike {
  unregister(): Promise<boolean>;
}

export interface ServiceWorkerContainerLike {
  register(scriptURL: string): Promise<unknown>;
  getRegistrations(): Promise<readonly ServiceWorkerRegistrationLike[]>;
}

/**
 * Vite の変換済みモジュールを古い Service Worker が保持すると、main/Worker 間で
 * 異なる版が同時に動く。開発時は登録を残さず、本番だけオフライン対応を有効にする。
 */
export function configureServiceWorker(
  container: ServiceWorkerContainerLike,
  isProduction: boolean,
): void {
  if (isProduction) {
    void container.register("/sw.js");
    return;
  }

  void container.getRegistrations().then((registrations) => Promise.all(
    registrations.map((registration) => registration.unregister()),
  ));
}
