import { Page } from 'playwright';

export class StreamingSessionEntity {
  id: string;
  url: string;
  width: number;
  height: number;
  page: Page;
  startTime: Date;
  endTime?: Date;
  status: 'active' | 'inactive' | 'closed';
  context: string;

  constructor(data: Partial<StreamingSessionEntity>) {
    Object.assign(this, data);
  }

  close() {
    this.status = 'closed';
    this.endTime = new Date();
  }

  getDuration(): number {
    const endTime = this.endTime || new Date();
    return endTime.getTime() - this.startTime.getTime();
  }

  toJSON() {
    return {
      id: this.id,
      url: this.url,
      width: this.width,
      height: this.height,
      startTime: this.startTime,
      endTime: this.endTime,
      status: this.status,
      duration: this.getDuration(),
      context: this.context,
    };
  }
}