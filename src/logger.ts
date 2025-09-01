import { createLogger, format, transports } from 'winston';

const levelFilter = (level: string) =>
  format((info, opts) => {
    if (info.level != level) {
      return false;
    }
    return info;
  })();

const logger = createLogger({
  level: 'info',
  format: format.combine(
    format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    format.json()
  ),
  transports: [
    new transports.Console({
      format: format.combine(format.colorize(), format.simple()),
    }),
    new transports.File({
      filename: 'logs/error.log',
      level: 'error',
      format: format.combine(levelFilter('error'), format.json()),
    }),
    new transports.File({
      filename: 'logs/combined.log',
      format: format.json(),
    }),
  ],
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.simple(),
        levelFilter('debug')
      ),
    })
  );
}

export default logger;
