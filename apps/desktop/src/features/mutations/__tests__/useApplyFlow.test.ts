import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ResourceRef } from '@kide/bindings';

// Mock the API module before importing useApplyFlow
vi.mock('../../../api/mutate', () => ({
  previewApply: vi.fn(),
  applyResource: vi.fn(),
}));

import { useApplyFlow } from '../useApplyFlow';
import * as mutateApi from '../../../api/mutate';
import type { DiffResult } from '../../../api/mutate';

const mockPreviewApply = vi.mocked(mutateApi.previewApply);
const mockApplyResource = vi.mocked(mutateApi.applyResource);

const resourceRef: ResourceRef = {
  clusterId: 'test',
  group: 'apps',
  version: 'v1',
  kind: 'Deployment',
  namespace: 'default',
  name: 'my-deploy',
};

const diffResult: DiffResult = {
  resourceRef,
  entries: [{ path: '.spec.replicas', before: '1', after: '3' }],
  hasConflict: false,
};

describe('useApplyFlow', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('preview: sets dialogVisible and entries on success', async () => {
    mockPreviewApply.mockResolvedValueOnce(diffResult);
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec:\n  replicas: 3\n');

    expect(flow.dialogVisible.value).toBe(true);
    expect(flow.entries.value).toEqual(diffResult.entries);
    expect(flow.hasConflict.value).toBe(false);
    expect(flow.error.value).toBeNull();
    expect(flow.previewing.value).toBe(false);
  });

  it('preview: sets error and keeps dialog closed on failure', async () => {
    mockPreviewApply.mockRejectedValueOnce({ code: 'Unknown', message: 'server error' });
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');

    expect(flow.dialogVisible.value).toBe(false);
    expect(flow.error.value).toBe('server error');
  });

  it('preview: formats Conflict error with managedBy', async () => {
    mockPreviewApply.mockRejectedValueOnce({
      code: 'Conflict',
      message: 'field conflict',
      managedBy: 'helm',
    });
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');

    expect(flow.error.value).toBe('Conflict (owned by "helm"): field conflict');
    expect(flow.hasConflict.value).toBe(false);
  });

  it('preview: sets hasConflict when diff result has conflict', async () => {
    mockPreviewApply.mockResolvedValueOnce({ ...diffResult, hasConflict: true });
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');

    expect(flow.hasConflict.value).toBe(true);
    expect(flow.dialogVisible.value).toBe(true);
  });

  it('confirm: applies resource and sets succeeded', async () => {
    mockPreviewApply.mockResolvedValueOnce(diffResult);
    mockApplyResource.mockResolvedValueOnce(undefined);
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec:\n  replicas: 3\n');
    await flow.confirm(false);

    expect(mockApplyResource).toHaveBeenCalledWith(resourceRef, 'spec:\n  replicas: 3\n', false);
    expect(flow.succeeded.value).toBe(true);
    expect(flow.dialogVisible.value).toBe(false);
  });

  it('confirm: force=true passes force flag to applyResource', async () => {
    mockPreviewApply.mockResolvedValueOnce({ ...diffResult, hasConflict: true });
    mockApplyResource.mockResolvedValueOnce(undefined);
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');
    await flow.confirm(true);

    expect(mockApplyResource).toHaveBeenCalledWith(expect.anything(), expect.anything(), true);
  });

  it('confirm: sets error on apply failure', async () => {
    mockPreviewApply.mockResolvedValueOnce(diffResult);
    mockApplyResource.mockRejectedValueOnce({ code: 'Forbidden', message: 'not allowed' });
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');
    await flow.confirm(false);

    expect(flow.succeeded.value).toBe(false);
    expect(flow.error.value).toBe('not allowed');
    expect(flow.dialogVisible.value).toBe(true);
  });

  it('confirm: does nothing if preview was not called', async () => {
    const flow = useApplyFlow();
    await flow.confirm(false);
    expect(mockApplyResource).not.toHaveBeenCalled();
  });

  it('cancel: closes dialog', async () => {
    mockPreviewApply.mockResolvedValueOnce(diffResult);
    const flow = useApplyFlow();

    await flow.preview(resourceRef, 'spec: {}');
    expect(flow.dialogVisible.value).toBe(true);

    flow.cancel();
    expect(flow.dialogVisible.value).toBe(false);
  });
});
