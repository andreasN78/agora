"""Offline tests for news sentiment helpers (no network)."""

from __future__ import annotations

from agora.providers.news import label_for, score_sentiment


def test_label_for_thresholds():
    assert label_for(0.5) == "Positive"
    assert label_for(-0.5) == "Negative"
    assert label_for(0.0) == "Neutral"
    assert label_for(None) is None


def test_score_sentiment_positive_vs_negative():
    pos_score, pos_label = score_sentiment("Company reports record profit and strong growth")
    neg_score, neg_label = score_sentiment("Company faces lawsuit and crashes amid huge losses")
    assert pos_score is not None and pos_score > 0 and pos_label == "Positive"
    assert neg_score is not None and neg_score < 0 and neg_label == "Negative"


def test_score_sentiment_empty():
    assert score_sentiment("") == (None, None)
    assert score_sentiment(None) == (None, None)
