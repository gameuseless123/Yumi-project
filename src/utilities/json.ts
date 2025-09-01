import * as path from 'path';
import * as fs from 'fs';
import { YAccountConfig, YConfig } from '../types/config';

/**
 * Load configuration from a JSON file.
 * @param fileName
 * @returns
 */
export function loadConfig(): YConfig | null {
  const configPath = path.resolve(
    __dirname,
    '..',
    '..',
    'config',
    'settings.json'
  );
  try {
    const rawConfig = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(rawConfig);
  } catch (error) {
    console.error(`Failed to load configuration file at: ${configPath}`);
    console.error('Error:', error);
    return null;
  }
}

/**
 * Load account configuration from a JSON file.
 * @param accountFileName
 * @returns
 */
export function loadAccount(accountFileName: string): YAccountConfig | null {
  const configPath = path.resolve(
    __dirname,
    '..',
    '..',
    'config',
    'accounts',
    accountFileName
  );
  try {
    const rawConfig = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(rawConfig);
  } catch (error) {
    console.error(`Failed to load configuration file at: ${configPath}`);
    console.error('Error:', error);
    return null;
  }
}
