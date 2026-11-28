import type {
  HelmRelease,
  HelmInstallParams,
  HelmUpgradeParams,
} from '@kide/bindings';

const _releases = new Map<string, HelmRelease>();

function releaseKey(namespace: string, name: string): string {
  return `${namespace}/${name}`;
}

export function helmList(
  _clusterId: string,
  namespace: string | null,
): Promise<HelmRelease[]> {
  const releases = [..._releases.values()];
  return Promise.resolve(
    namespace ? releases.filter((r) => r.namespace === namespace) : releases,
  );
}

export function helmInstall(params: HelmInstallParams): Promise<HelmRelease> {
  const release: HelmRelease = {
    name: params.releaseName,
    namespace: params.namespace,
    chart: params.chart,
    chartVersion: '0.0.0-mock',
    appVersion: '0.0.0-mock',
    status: 'deployed',
    revision: 1,
    updated: new Date().toISOString(),
  };
  _releases.set(releaseKey(params.namespace, params.releaseName), release);
  return Promise.resolve(release);
}

export function helmUninstall(
  _clusterId: string,
  namespace: string,
  releaseName: string,
): Promise<void> {
  _releases.delete(releaseKey(namespace, releaseName));
  return Promise.resolve();
}

export function helmUpgrade(params: HelmUpgradeParams): Promise<HelmRelease> {
  const key = releaseKey(params.namespace, params.releaseName);
  const existing = _releases.get(key);
  const revision = existing ? existing.revision + 1 : 1;
  const release: HelmRelease = {
    name: params.releaseName,
    namespace: params.namespace,
    chart: params.chart,
    chartVersion: '0.0.0-mock',
    appVersion: '0.0.0-mock',
    status: 'deployed',
    revision,
    updated: new Date().toISOString(),
  };
  _releases.set(key, release);
  return Promise.resolve(release);
}
