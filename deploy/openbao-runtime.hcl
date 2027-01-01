# Uitsluitend decrypt voor de bestaande RTG-sleutels. Geen create, encrypt,
# rotate, export, delete of beleidsbeheer. Gebruik een afzonderlijke workload
# identity per omgeving; laat een OpenBao Agent het korte token vernieuwen.
path "transit/decrypt/rtg-identiteit" { capabilities = ["update"] }
path "transit/decrypt/rtg-opslag" { capabilities = ["update"] }
path "transit/decrypt/rtg-sessies" { capabilities = ["update"] }
