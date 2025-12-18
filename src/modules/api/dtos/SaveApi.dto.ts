import { ApiModel } from "../schema/api.schema";
import { OmitType } from "@nestjs/swagger";


export class SaveApiDto extends OmitType(ApiModel, ['createdBy', 'createdAt', 'modifiedBy', 'modifiedAt'] as const) {}