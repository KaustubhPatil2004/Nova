import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class SaveDeltaTestConfigDto {
  @ApiPropertyOptional({ example: 'https://cortex.example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  baseUrl?: string;

  @ApiPropertyOptional({
    example: 'cortex_xxxxxxxxxxxxxxxxxxxx',
    description:
      'Cortex API key. Omit to keep the stored key; send "" to clear it. Never returned.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  apiKey?: string;

  @ApiPropertyOptional({
    example: 'https://nova.healthrx.co.in',
    description:
      "NOVA's public web address, used to build the result links shown in DeltaTest. Must be " +
      'reachable from the DeltaTest user’s browser.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  novaWebUrl?: string;

  @ApiPropertyOptional({ example: true, description: 'Pause reporting without losing the key.' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class DeltaTestConfigStatusDto {
  @ApiProperty() baseUrl: string;
  @ApiProperty() novaWebUrl: string;
  @ApiProperty() isApiKeyConfigured: boolean;
  @ApiProperty() enabled: boolean;
  @ApiProperty() isConfigured: boolean;
  @ApiProperty({ enum: ['database', 'environment', 'none'] }) source: string;
}
