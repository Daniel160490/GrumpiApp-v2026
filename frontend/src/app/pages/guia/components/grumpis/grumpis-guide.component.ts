import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ImageFallbackDirective } from '../../../../shared/image-fallback.directive';

@Component({
  selector: 'app-grumpis-rules',
  standalone: true,
  imports: [CommonModule, RouterModule, ImageFallbackDirective],
  templateUrl: './grumpis-guide.component.html',
  styleUrls: ['./grumpis-guide.component.scss']
})
export class GrumpisRulesComponent {
}