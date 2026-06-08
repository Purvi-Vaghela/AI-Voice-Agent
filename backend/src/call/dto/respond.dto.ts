import { IsString, IsNotEmpty } from 'class-validator';

export class RespondDto {
  @IsString()
  @IsNotEmpty()
  callId: string;

  @IsString()
  @IsNotEmpty()
  transcript: string;
}
