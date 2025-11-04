export interface BrowserEventEntity {
  id: string;
  sessionId: string;
  type: 'click' | 'mousemove' | 'keydown' | 'scroll' | 'drag' | 'canvasResize' | 'refresh' | 'navigateBack';
  data: any;
  timestamp: Date;
}

export class BrowserEvent implements BrowserEventEntity {
  id: string;
  sessionId: string;
  type: 'click' | 'mousemove' | 'keydown' | 'scroll' | 'drag' | 'canvasResize' | 'refresh' | 'navigateBack';
  data: any;
  timestamp: Date;

  constructor(data: Partial<BrowserEventEntity>) {
    this.id = data.id || this.generateId();
    this.sessionId = data.sessionId || '';
    this.type = data.type || 'click';
    this.data = data.data || {};
    this.timestamp = data.timestamp || new Date();
  }

  private generateId(): string {
    return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  toJSON() {
    return {
      id: this.id,
      sessionId: this.sessionId,
      type: this.type,
      data: this.data,
      timestamp: this.timestamp,
    };
  }
}