import { Avatar, Badge, Card, CardContent } from '@social-platform/ui';

// A single discovery result. Shows only the public, privacy-safe fields the API
// returns (age, never date of birth; coarse city only; no contact details).
export default function ProfileCard({ profile }) {
  const { displayName, age, city, gender, languages, interests, avatarUrl, verificationStatus } =
    profile;
  const tags = [...(languages ?? []), ...(interests ?? [])].slice(0, 4);
  const subtitle = [gender, city].filter(Boolean).join(' · ');

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col items-center gap-3 p-4 text-center">
        <Avatar src={avatarUrl} name={displayName} size={72} />
        <div className="min-w-0">
          <div className="flex items-center justify-center gap-1.5">
            <span className="truncate font-semibold text-ink">{displayName}</span>
            {age != null && <span className="text-sm text-ink opacity-70">· {age}</span>}
          </div>
          <div className="mt-0.5 truncate text-xs text-ink opacity-60">{subtitle || '—'}</div>
        </div>
        {verificationStatus === 'VERIFIED' && <Badge tone="success">Verified</Badge>}
        {tags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
