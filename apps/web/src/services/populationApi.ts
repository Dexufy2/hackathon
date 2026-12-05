import type { DataPack, Result, StateCode } from '@civic/core';
import type { CsvPreview, MappingSummary, PublicEvidence } from '@domain/population';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Population routes: pick public DOSM states, or upload a private CSV and say which column holds which fact.
// Also the DOSM data pack itself, which the population screen shows as evidence.

/** Picks the states to test against and returns each one's DOSM evidence. */
export function choosePublicStates(projectId: string, states: StateCode[]): Promise<Result<PublicEvidence>> {
  return apiSend<PublicEvidence>('PUT', projectPath(projectId, 'population', 'public'), { states });
}

/** Uploads a private CSV list and returns its headers, a guessed mapping and the first rows. */
export function uploadPopulationCsv(projectId: string, file: File): Promise<Result<CsvPreview>> {
  const form = new FormData();
  form.append('file', file);
  return apiSend<CsvPreview>('POST', projectPath(projectId, 'population', 'csv'), form);
}

/** Checks the uploaded rows with a column mapping and returns the quality check, saving nothing. */
export function checkPrivateColumns(projectId: string, mapping: Record<string, string>): Promise<Result<MappingSummary>> {
  return apiSend<MappingSummary>('POST', projectPath(projectId, 'population', 'private', 'check'), { mapping });
}

/** Saves the uploaded rows with a column mapping as the list to test, and returns the quality check. */
export function mapPrivateColumns(projectId: string, mapping: Record<string, string>): Promise<Result<MappingSummary>> {
  return apiSend<MappingSummary>('PUT', projectPath(projectId, 'population', 'private'), { mapping });
}

/** Reads the DOSM data pack: every state's households, income bins, internet access and sources. */
export function getDataPack(): Promise<Result<DataPack>> {
  return apiGet<DataPack>('/api/datapack');
}
