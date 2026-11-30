import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type ClaimInput = {
  organizationId: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
  module: 'emr' | 'lis' | 'conversation';
  artifactType: 'patient' | 'staff' | 'participant';
  artifactId: string;
  createdBy?: string | null;
};

/**
 * Talks to identity's people registry.
 *
 * Identity owns the phone/email/username for an organisation, so creating a
 * patient claims a link instead of silently duplicating a person. A clash comes
 * back as 409 and is re-thrown as-is so the UI can offer "link or change number".
 */
@Injectable()
export class IdentityRegistryClient {
  private readonly logger = new Logger(IdentityRegistryClient.name);

  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    return (
      this.config.get<string>('IDENTITY_SERVICE_URL') ?? 'http://localhost:8092'
    ).replace(/\/+$/, '');
  }

  private get apiKey(): string {
    return this.config.get<string>('INTERNAL_API_KEY') ?? 'rxsoft-internal-key';
  }

  /** Returns the identity user id this artifact belongs to. Throws 409 on clash. */
  async claim(input: ClaimInput): Promise<string> {
    const response = await fetch(`${this.baseUrl}/internal/identities/claim`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
      },
      body: JSON.stringify(input),
    }).catch((error: Error) => {
      this.logger.error(`[registry] claim request failed: ${error.message}`);
      throw error;
    });

    const body = (await response.json().catch(() => ({}))) as Record<string, any>;

    if (response.status === 409) {
      throw new ConflictException({
        message:
          'This phone/email/username already belongs to another person in this organisation',
        conflict: body.conflict ?? null,
      });
    }
    if (!response.ok || !body.userId) {
      throw new Error(
        `Identity registry rejected the claim (${response.status}): ${body.message ?? 'no detail'}`,
      );
    }
    return String(body.userId);
  }
}
