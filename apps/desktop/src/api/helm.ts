import { commands } from '@kide/bindings';

export type {
  HelmRelease,
  HelmReleaseStatus,
  HelmInstallParams,
  HelmUpgradeParams,
  HelmError,
} from '@kide/bindings';

import type {
  HelmRelease as HelmReleaseType,
  HelmInstallParams as HelmInstallParamsType,
  HelmUpgradeParams as HelmUpgradeParamsType,
} from '@kide/bindings';

/** List Helm releases in a cluster, optionally filtered by namespace. */
export function helmList(
  clusterId: string,
  namespace: string | null,
): Promise<HelmReleaseType[]> {
  return commands.helmList(clusterId, namespace);
}

/** Install a Helm chart. */
export function helmInstall(params: HelmInstallParamsType): Promise<HelmReleaseType> {
  return commands.helmInstall(params);
}

/** Uninstall a Helm release. */
export function helmUninstall(
  clusterId: string,
  namespace: string,
  releaseName: string,
): Promise<void> {
  return commands.helmUninstall(clusterId, namespace, releaseName).then(() => {});
}

/** Upgrade (or install) a Helm release. */
export function helmUpgrade(params: HelmUpgradeParamsType): Promise<HelmReleaseType> {
  return commands.helmUpgrade(params);
}
