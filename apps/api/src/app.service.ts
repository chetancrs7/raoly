import { Injectable } from '@nestjs/common';
import { APP_NAME } from '@pm/shared';

export interface HealthResponse {
  status: 'ok';
  ts: string;
  app: string;
}

@Injectable()
export class AppService {
  getHealth(): HealthResponse {
    return { status: 'ok', ts: new Date().toISOString(), app: APP_NAME };
  }
}
