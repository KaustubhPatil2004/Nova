import { Page } from 'playwright';

export interface PageInfo {
  pageId: string;
  page: Page;
  url: string;
  isActive: boolean;
  createdAt: Date;
}

export class StreamingSessionEntity {
  id: string;
  url: string;
  width: number;
  height: number;
  page: Page;
  pages: PageInfo[] = [];
  activePageIndex: number = 0;
  startTime: Date;
  endTime?: Date;
  status: 'active' | 'inactive' | 'closed';
  context: string;

  constructor(data: Partial<StreamingSessionEntity>) {
    Object.assign(this, data);
    if (this.page && this.pages.length === 0) {
      const pageId = this.generatePageId();
      this.pages.push({
        pageId,
        page: this.page,
        url: this.url,
        isActive: true,
        createdAt: new Date(),
      });
    }
  }

  private generatePageId(): string {
    return `page_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  addPage(page: Page, url: string): PageInfo {
    const pageId = this.generatePageId();
    const pageInfo: PageInfo = {
      pageId,
      page,
      url,
      isActive: false,
      createdAt: new Date(),
    };
    this.pages.push(pageInfo);
    return pageInfo;
  }

  removePage(pageId: string): boolean {
    const index = this.pages.findIndex(p => p.pageId === pageId);
    if (index !== -1 && index !== 0) {
      this.pages.splice(index, 1);
      if (this.activePageIndex >= this.pages.length) {
        this.activePageIndex = this.pages.length - 1;
        this.setActivePage(this.activePageIndex);
      }
      return true;
    }
    return false;
  }

  setActivePage(index: number): boolean {
    if (index >= 0 && index < this.pages.length) {
      this.pages.forEach(p => p.isActive = false);
      this.pages[index].isActive = true;
      this.activePageIndex = index;
      // this.page = this.pages[index].page;
      return true;
    }
    return false;
  }

  setActivePageById(pageId: string): boolean {
    const index = this.pages.findIndex(p => p.pageId === pageId);
    return this.setActivePage(index);
  }

  getActivePage(): Page | null {
    const activePageInfo = this.pages.find(p => p.isActive);
    return activePageInfo?.page || null;
  }

  getActivePageInfo(): PageInfo | null {
    return this.pages.find(p => p.isActive) || null;
  }

  getPageIds(): string[] {
    return this.pages.map(p => p.pageId);
  }

  getPageById(pageId: string): Page | null {
    const pageInfo = this.pages.find(p => p.pageId === pageId);
    return pageInfo?.page || null;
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
      pages: this.pages.map(p => ({
        pageId: p.pageId,
        url: p.url,
        isActive: p.isActive,
        createdAt: p.createdAt,
      })),
      activePageIndex: this.activePageIndex,
    };
  }
}