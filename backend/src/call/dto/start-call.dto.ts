import { IsString, IsOptional } from 'class-validator';

export class StartCallDto {
  @IsOptional()
  @IsString()
  callerName?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
