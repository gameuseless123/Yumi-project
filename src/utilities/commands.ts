import { COMMAND_ALIASES } from '../data/commands';

/**
 * Get a random alias for a command.
 * @param command The command to get an alias for.
 * @returns A random alias for the command or the command itself if not found.
 */
export function getRandomCommandAlias(command: string): string {
  const aliases = COMMAND_ALIASES[command as keyof typeof COMMAND_ALIASES];
  if (aliases) {
    return aliases[Math.floor(Math.random() * aliases.length)];
  }
  return command;
}
