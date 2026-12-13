import { useCallback, useEffect, useState } from 'react';
import {
  DiagnosticIssue,
  getPlatformState,
  IssueSeverity,
  recordDiagnosticIssue,
  resolveDiagnosticIssue,
  subscribePlatformState,
} from '../services/platformStore';

export function usePanelHealthMonitor(companySlug?: string) {
  const [issues, setIssues] = useState<DiagnosticIssue[]>(() => getPlatformState().issues);

  useEffect(() => {
    const sync = () => setIssues(getPlatformState().issues);
    sync();
    return subscribePlatformState(sync);
  }, []);

  const reportError = useCallback(
    (input: {
      companySlug?: string;
      companyName?: string;
      category: DiagnosticIssue['category'];
      severity?: IssueSeverity;
      message: string;
      stackOrMeta?: string;
      fileMeta?: { name: string; sizeKb: number; format: string };
      gpsJson?: string;
    }) => {
      return recordDiagnosticIssue({
        companySlug: input.companySlug ?? companySlug ?? 'unknown-tenant',
        companyName: input.companyName ?? input.companySlug ?? companySlug ?? 'Unknown Workspace',
        category: input.category,
        severity: input.severity ?? 'Critical',
        message: input.message,
        stackOrMeta: input.stackOrMeta,
        fileMeta: input.fileMeta,
        gpsJson: input.gpsJson,
      });
    },
    [companySlug],
  );

  const resolveIssue = useCallback((issueId: string) => {
    resolveDiagnosticIssue(issueId);
  }, []);

  const companyIssues = companySlug ? issues.filter((i) => i.companySlug === companySlug) : issues;

  return {
    issues,
    companyIssues,
    reportError,
    resolveIssue,
  };
}
