#!/usr/bin/env python3
"""LoRA-fine-tuning van het RTG Kompas-brein op de goedgekeurde voorbeelden.

Voor de EIGEN SERVER met een NVIDIA-GPU. Dit script is geschreven op
21 december 2026 en nog NIET gedraaid: de omgeving waarin het ontstond had geen
GPU. Draai eerst een proefronde met --max-stappen=20 voordat je een echte
training start.

Wat het doet:
  1. leest .release/finetune/train.jsonl (npm run finetune:exporteer)
  2. traint een LoRA-adapter op het basismodel, met verlies ALLEEN op de
     antwoorden van de assistent: het model leert antwoorden, niet vragen
  3. voegt adapter en basis samen en schrijft het resultaat naar --uit

Daarna (zie docs/lokale-intelligentie.md):
  python llama.cpp/convert_hf_to_gguf.py <uit> --outfile rtg-kompas-ft.gguf --outtype q8_0
  ollama create rtg-kompas-brein-ft -f Modelfile.ft     (FROM ./rtg-kompas-ft.gguf)
  npm run finetune:vergelijk -- --basis=rtg-kompas-brein --nieuw=rtg-kompas-brein-ft

Het basismodel moet hetzelfde model zijn als het Ollama-brein dat je vervangt
(standaard Qwen/Qwen3-8B voor qwen3:8b), anders vergelijk je appels met peren.
"""
import argparse
import json
import pathlib

import torch
from datasets import Dataset
from peft import LoraConfig, get_peft_model
from transformers import (AutoModelForCausalLM, AutoTokenizer, DataCollatorForSeq2Seq,
                          Trainer, TrainingArguments)

WORTEL = pathlib.Path(__file__).resolve().parents[2]
AFWIJKINGEN = []


def lees(pad):
    with open(pad, encoding="utf-8") as f:
        return [json.loads(r)["messages"] for r in f if r.strip()]


def maak_tokeniseer(tok, max_lengte):
    """Verlies alleen op de LAATSTE assistentbeurt: alles daarvoor krijgt -100."""
    def tokeniseer(voorbeeld):
        berichten = voorbeeld["messages"]
        volledig = tok.apply_chat_template(berichten, tokenize=True, add_generation_prompt=False)
        prompt = tok.apply_chat_template(berichten[:-1], tokenize=True, add_generation_prompt=True)
        volledig = volledig[:max_lengte]
        # Sommige chatsjablonen (Qwen3 met <think>) schrijven het einde van de
        # vraag net anders als er een antwoord achter staat. Dan is de vraag geen
        # exacte prefix: we maskeren tot het gemeenschappelijke begin en TELLEN
        # het, want wat erna komt krijgt wel verlies. Veel afwijkingen betekent:
        # sjabloon nakijken voordat je traint.
        n = 0
        while n < min(len(prompt), len(volledig)) and prompt[n] == volledig[n]:
            n += 1
        if n < len(prompt):
            AFWIJKINGEN.append(len(prompt) - n)
        labels = [-100] * n + volledig[n:]
        return {"input_ids": volledig, "attention_mask": [1] * len(volledig), "labels": labels}
    return tokeniseer


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--basis", default="Qwen/Qwen3-8B")
    p.add_argument("--data", default=str(WORTEL / ".release/finetune/train.jsonl"))
    p.add_argument("--uit", default=str(WORTEL / ".release/finetune/model"))
    p.add_argument("--epochs", type=float, default=2.0)
    p.add_argument("--lr", type=float, default=2e-4)
    p.add_argument("--rang", type=int, default=16, help="LoRA-rang (r)")
    p.add_argument("--max-lengte", type=int, default=4096)
    p.add_argument("--max-stappen", type=int, default=-1, help="proefronde: stop na zoveel stappen; 0 = alleen de data en het sjabloon controleren, zonder GPU")
    a = p.parse_args()

    tok = AutoTokenizer.from_pretrained(a.basis)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    data = Dataset.from_list([{"messages": m} for m in lees(a.data)])
    data = data.map(maak_tokeniseer(tok, a.max_lengte), remove_columns=["messages"])
    if AFWIJKINGEN:
        print(f"LET OP: bij {len(AFWIJKINGEN)} voorbeelden was de vraag geen exacte prefix "
              f"(tot {max(AFWIJKINGEN)} tokens). Kijk het chatsjabloon na; met --max-stappen=0 stop je hier.")
    if a.max_stappen == 0:
        return
    if not torch.cuda.is_available():
        raise SystemExit("Geen CUDA-GPU gevonden. Dit script is voor de eigen server met een NVIDIA-kaart.")

    model = AutoModelForCausalLM.from_pretrained(a.basis, torch_dtype=torch.bfloat16, device_map="auto")
    model = get_peft_model(model, LoraConfig(
        r=a.rang, lora_alpha=a.rang * 2, lora_dropout=0.05, task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
    model.print_trainable_parameters()

    adapter = pathlib.Path(a.uit) / "adapter"
    Trainer(
        model=model,
        args=TrainingArguments(output_dir=str(adapter), num_train_epochs=a.epochs, max_steps=a.max_stappen,
                               learning_rate=a.lr, per_device_train_batch_size=1, gradient_accumulation_steps=8,
                               lr_scheduler_type="cosine", warmup_ratio=0.05, logging_steps=10,
                               save_strategy="epoch", bf16=True, report_to=[]),
        train_dataset=data,
        data_collator=DataCollatorForSeq2Seq(tok, padding=True, label_pad_token_id=-100),
    ).train()

    samengevoegd = model.merge_and_unload()
    samengevoegd.save_pretrained(a.uit)
    tok.save_pretrained(a.uit)
    print("Klaar: " + a.uit + ". Zet het om naar GGUF en toets het met npm run finetune:vergelijk.")


if __name__ == "__main__":
    main()
