# crx.pl <file.crx> <id> <zip-out> : checks a CRX3 is the extension <id> (its key gives that ID), writes its zip, prints its key (base64)
use strict; use Digest::SHA qw(sha256); use MIME::Base64;
my ($f, $id, $zo) = @ARGV; open(my $h, "<:raw", $f) or die "open\n"; local $/; my $d = <$h>; close $h;
die "not a CRX3\n" unless substr($d, 0, 4) eq "Cr24" && unpack("V", substr($d, 4, 4)) == 3;
my $hl = unpack("V", substr($d, 8, 4)); my $hdr = substr($d, 12, $hl); my $zip = substr($d, 12 + $hl);
sub vint { my ($s, $p) = @_; my ($v, $sh) = (0, 0); while (1) { my $b = ord(substr($$s, $$p++, 1)); $v |= ($b & 127) << $sh; last unless $b & 128; $sh += 7 } $v }
sub fields { my $s = shift; my ($p, @o) = (0); while ($p < length $s) { my $t = vint(\$s, \$p); my ($n, $w) = ($t >> 3, $t & 7);
  if ($w == 2) { my $l = vint(\$s, \$p); push @o, [$n, substr($s, $p, $l)]; $p += $l } elsif ($w == 0) { vint(\$s, \$p) } else { die "proto\n" } } @o }
my ($cid, @keys) = ("");
for my $x (fields($hdr)) { if ($x->[0] == 10000) { for (fields($x->[1])) { $cid = $_->[1] if $_->[0] == 1 } }
  elsif ($x->[0] == 2) { for (fields($x->[1])) { push @keys, $_->[1] if $_->[0] == 1 } } }
my $toid = sub { join "", map { chr(97 + hex $_) } split //, unpack("H32", shift) };
my ($key) = grep { $toid->(sha256($_)) eq $id } @keys;
die "not $id\n" unless $key && $toid->($cid) eq $id;
open(my $z, ">:raw", $zo) or die "write\n"; print $z $zip; close $z; print encode_base64($key, "");
