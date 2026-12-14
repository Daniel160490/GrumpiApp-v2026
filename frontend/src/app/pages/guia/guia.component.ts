import { CommonModule } from '@angular/common';
import { Component, ElementRef, inject, ViewChild } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { map, tap } from 'rxjs';
import { GUIDE_SECTIONS, GuideSection } from './guide-content';
import { GUIDE_GRUMPI_CARDS, GUIDE_VISUALS, GuideVisual, GuideVisualGroup } from './guide-visuals';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';

@Component({
  selector: 'app-guia',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective],
  templateUrl: './guia.component.html',
  styleUrls: ['./guia.component.scss']
})
export class GuideComponent {
  private readonly route = inject(ActivatedRoute);
  @ViewChild('visualDialog') private visualDialog?: ElementRef<HTMLDialogElement>;
  readonly sections = GUIDE_SECTIONS;
  readonly grumpiCards = GUIDE_GRUMPI_CARDS;
  visibleCardCount = 20;
  selectedVisual: GuideVisual | null = null;
  readonly page$ = this.route.paramMap.pipe(tap(() => {
    this.closeVisual();
    this.visibleCardCount = 20;
  }), map(params => {
    const id = params.get('section');
    const index = this.sections.findIndex(section => section.id === id);
    return {
      id,
      section: index >= 0 ? this.sections[index] : null,
      previous: index > 0 ? this.sections[index - 1] : null,
      next: index >= 0 && index < this.sections.length - 1 ? this.sections[index + 1] : null
    };
  }));

  visualsAt(section: GuideSection, index: number): GuideVisualGroup[] {
    return (GUIDE_VISUALS[section.id] ?? []).filter(group => group.after === index);
  }

  menuTitle(section: GuideSection): string {
    return section.title.replace(/^\d+(?:\.\d+)*\s*-\s*/, '');
  }

  openVisual(visual: GuideVisual): void {
    this.selectedVisual = visual;
    this.visualDialog?.nativeElement.showModal();
  }

  closeVisual(): void {
    if (this.visualDialog?.nativeElement.open) this.visualDialog.nativeElement.close();
    this.selectedVisual = null;
  }

  onVisualClosed(): void {
    if (!this.visualDialog?.nativeElement.open) this.selectedVisual = null;
  }

  isActivity(text: string): boolean {
    return /^(\d+-|-\s)/.test(text);
  }

  hasSubheadings(section: GuideSection): boolean {
    return section.blocks.some(block => block.kind === 'heading');
  }

  jumpToHeading(index: number): void {
    const heading = document.getElementById(`guide-part-${index}`);
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }
}
